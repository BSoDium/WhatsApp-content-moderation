import { getGlassEngine } from '@/components/liquid-glass/engine';
import { prefersSolidGlass } from '@/lib/solidGlass';
import type { GlassViewSpec } from '@/components/liquid-glass/controls/glass/runtime';

const FALLBACK_DELAY_MS = 1000;
const SIZE_PX = 8;
const DISPOSE_AFTER_MS = 500;

async function warm(): Promise<void> {
  const [{ getGlassRuntime }, { pressedLens }] = await Promise.all([
    import('@/components/liquid-glass/controls/glass/runtime'),
    import('@/components/liquid-glass/controls/glass/physics'),
  ]);
  const size = { w: SIZE_PX, h: SIZE_PX };
  const lens = { ...pressedLens(0, size, size, 1), x: SIZE_PX / 2, y: SIZE_PX / 2, stretchX: 1, stretchY: 1, shiftX: 0 };
  const spec: GlassViewSpec = { width: SIZE_PX, height: SIZE_PX, unit: 1, draw: () => lens };
  const runtime = await getGlassRuntime();
  // The driver finishes compiling a shader on its first draw, so one frame is drawn on a canvas that is never shown.
  const view = await runtime.createView(document.createElement('canvas'), () => spec);
  setTimeout(view.dispose, DISPOSE_AFTER_MS);
}

/** Compiles the kit's switch shaders while the page is idle. Otherwise the first switch does it, in the middle of the transition that brings it in. */
export function warmGlassControls(): void {
  if (prefersSolidGlass() || !getGlassEngine()) return;
  // Nothing depends on it: a switch that mounts asks for the same runtime and reports the failure itself.
  const start = () => void warm().catch(() => undefined);
  // Safari has no requestIdleCallback.
  if ('requestIdleCallback' in window) window.requestIdleCallback(start);
  else setTimeout(start, FALLBACK_DELAY_MS);
}
