import { useSyncExternalStore } from 'react';
import { isChoppy } from '@/lib/glassFrames';

const REDUCED_TRANSPARENCY_QUERY = '(prefers-reduced-transparency: reduce)';
// Per tab session: a device that was only busy gets its glass back on the next visit.
const SLOW_DEVICE_KEY = 'glass-too-slow';
const CHOPPY_RUNS_BEFORE_SOLID = 3;
// React mounts what the press opened in the first frames, which says nothing about the glass.
const SETTLE_MS = 100;
const SAMPLE_MS = 500;

const reducedTransparency = window.matchMedia(REDUCED_TRANSPARENCY_QUERY);
const listeners = new Set<() => void>();
let slowDevice = readSlowDevice();
let choppyRuns = 0;
let sampling = false;

// Storage throws where the browser blocks it; the choice then lasts until the page is reloaded.
function readSlowDevice(): boolean {
  try {
    return sessionStorage.getItem(SLOW_DEVICE_KEY) !== null;
  } catch {
    return false;
  }
}

function markSlowDevice(): void {
  slowDevice = true;
  console.info('Glass effects turned off: animations kept dropping frames on this device');
  try {
    sessionStorage.setItem(SLOW_DEVICE_KEY, '1');
  } catch {
    // Handled by readSlowDevice.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  reducedTransparency.addEventListener('change', listener);
  return () => {
    listeners.delete(listener);
    reducedTransparency.removeEventListener('change', listener);
  };
}

/** Whether glass controls should be drawn as opaque CSS: the system asks for less transparency, or this device can't keep up with the glass. */
export function prefersSolidGlass(): boolean {
  return reducedTransparency.matches || slowDevice;
}

export function useSolidGlass(): boolean {
  return useSyncExternalStore(subscribe, prefersSolidGlass);
}

/** Call as a glass animation starts. After several choppy ones in a row, glass turns solid for the rest of the session. */
export function watchGlassAnimation(): void {
  if (sampling || prefersSolidGlass()) return;
  sampling = true;
  const start = performance.now() + SETTLE_MS;
  const frameTimes: number[] = [];
  let previous = start;

  function sample(now: number): void {
    if (now > start) {
      frameTimes.push(now - previous);
      previous = now;
    }
    if (now < start + SAMPLE_MS) {
      requestAnimationFrame(sample);
      return;
    }
    sampling = false;
    choppyRuns = isChoppy(frameTimes) ? choppyRuns + 1 : 0;
    if (choppyRuns >= CHOPPY_RUNS_BEFORE_SOLID) markSlowDevice();
  }
  requestAnimationFrame(sample);
}
