const GAP_PX = 16;
// Room for the title that sticks to the top of the page.
const TOP_ROOM_PX = 56;

interface FieldPosition {
  top: number;
  bottom: number;
  // The point that matters most in a field taller than the space left, or null for all of it.
  focusY: number | null;
  viewTop: number;
  viewBottom: number;
}

/** How far to scroll so that a field clears the keyboard, without pushing its start out at the top. 0 when it is already in view. */
export function fieldOverlap({ top, bottom, focusY, viewTop, viewBottom }: FieldPosition): number {
  const fits = bottom - top <= viewBottom - viewTop - TOP_ROOM_PX - GAP_PX;
  if (!fits && focusY !== null) return Math.max(0, focusY + GAP_PX * 2 - viewBottom);
  return Math.max(0, Math.min(bottom + GAP_PX - viewBottom, top - viewTop - TOP_ROOM_PX));
}
