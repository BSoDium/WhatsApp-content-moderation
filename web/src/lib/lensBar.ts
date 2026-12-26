/** For a `GlassPill` whose choices a `GlassLens` slides over. The lens is its second canvas: it takes no optics, and the kit's shading makes it darker than the bar. The kit measures from the bar's outer edge but places the lens inside its border: the margin takes that pixel back, or the lens would land off the flat highlight that replaces it. */
export const LENS_BAR =
  'isolate [&>canvas~canvas]:-m-px [&>canvas~canvas]:transition-[filter] [&>canvas~canvas]:duration-200 data-glass-traveling:[&>canvas~canvas]:brightness-110 dark:data-glass-traveling:[&>canvas~canvas]:brightness-110';

/** The flat highlight the lens leaves behind on the current choice, for an element marked `data-glass-highlight`. */
export const LENS_HIGHLIGHT = 'absolute inset-0 rounded-full bg-[#ededef] dark:bg-neutral-700 [[data-glass-moving]_&]:opacity-0';

/** The kit raises a second lens under a press held on a choice that isn't the current one. Ending that press for it leaves only the lens that travels there on the click. */
export function keepLensDown(pointerId: number): void {
  window.dispatchEvent(new PointerEvent('pointercancel', { pointerId }));
}
