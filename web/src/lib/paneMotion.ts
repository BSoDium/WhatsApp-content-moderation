// Material 3's "emphasized decelerate" curve.
export const EMPHASIZED_DECELERATE_EASE: [number, number, number, number] = [0.19, 0, 0, 1];
export const PANE_MOVE_S = 0.5;

/**
 * For what changes size as the header moves into or out of the title bar.
 * The same time and curve as the row's own movement, which Motion drives, so
 * that the pills shrink and travel as one. Only while the header is marked, or
 * the sizes would also lag behind a window being resized.
 */
export const TITLE_BAR_MORPH =
  'in-data-title-bar-switching:transition-[height,width,margin,padding,gap,opacity] in-data-title-bar-switching:duration-500 in-data-title-bar-switching:ease-[cubic-bezier(0.19,0,0,1)]';
