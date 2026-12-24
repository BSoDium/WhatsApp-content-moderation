import type { RowPosition } from './listReorder';

export interface VirtualRow {
  key: string;
  // Declared rather than measured, so that rows that were never drawn have a position too. The row's markup must have exactly this height.
  heightRem: number;
}

export interface PixelRange {
  top: number;
  bottom: number;
}

export type Slice = { kind: 'row'; index: number } | { kind: 'gap'; height: number };

const OVERSCAN_PX = 640;
// The range moves in steps, so that most scroll events draw nothing new.
const STEP_PX = 320;

export function layoutRows(rows: VirtualRow[], remPx: number): RowPosition[] {
  let top = 0;
  return rows.map(({ key, heightRem }) => {
    const position = { key, top, height: heightRem * remPx };
    top += position.height;
    return position;
  });
}

/** What to draw for a visible part of the list: that part, and enough around it to scroll into. */
export function drawnRange(visible: PixelRange): PixelRange {
  return {
    top: Math.floor((visible.top - OVERSCAN_PX) / STEP_PX) * STEP_PX,
    bottom: Math.ceil((visible.bottom + OVERSCAN_PX) / STEP_PX) * STEP_PX,
  };
}

/** The rows that reach into `range`, plus the pinned one, with everything between them as gaps of the right height. */
export function sliceRows(positions: RowPosition[], range: PixelRange, pinnedKey: string | null): Slice[] {
  const slices: Slice[] = [];
  let gap = 0;
  positions.forEach(({ key, top, height }, index) => {
    if (key !== pinnedKey && (top + height <= range.top || top >= range.bottom)) {
      gap += height;
      return;
    }
    if (gap > 0) slices.push({ kind: 'gap', height: gap });
    gap = 0;
    slices.push({ kind: 'row', index });
  });
  if (gap > 0) slices.push({ kind: 'gap', height: gap });
  return slices;
}
