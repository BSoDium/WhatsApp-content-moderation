import { useSyncExternalStore } from 'react';
import type { TitleBarArea } from './titleBar';

interface WindowControlsOverlay extends EventTarget {
  readonly visible: boolean;
  getTitlebarAreaRect: () => DOMRect;
}

let current: TitleBarArea | null = null;

// Chromium on desktop only, so it is missing from TypeScript's DOM types.
function overlay(): WindowControlsOverlay | undefined {
  return (navigator as Navigator & { windowControlsOverlay?: WindowControlsOverlay }).windowControlsOverlay;
}

function read(): TitleBarArea | null {
  const controls = overlay();
  if (!controls?.visible) {
    current = null;
    return current;
  }
  const { x, width, height } = controls.getTitlebarAreaRect();
  if (current?.x !== x || current.width !== width || current.height !== height) current = { x, width, height };
  return current;
}

function subscribe(onChange: () => void): () => void {
  const controls = overlay();
  controls?.addEventListener('geometrychange', onChange);
  return () => controls?.removeEventListener('geometrychange', onChange);
}

/** null unless the app is installed and its page extends under the window buttons, which the user can switch off from the title bar. */
export function useTitleBarArea(): TitleBarArea | null {
  return useSyncExternalStore(subscribe, read);
}
