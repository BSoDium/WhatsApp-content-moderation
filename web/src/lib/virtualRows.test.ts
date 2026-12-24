import { expect, test } from 'vitest';
import { drawnRange, layoutRows, sliceRows } from './virtualRows';

const REM_PX = 16;
const ROW_PX = 64;

function positions(count: number) {
  return layoutRows(Array.from({ length: count }, (_, i) => ({ key: `row-${i}`, heightRem: 4 })), REM_PX);
}

test('rows of different heights are laid out one after the other', () => {
  expect(layoutRows([{ key: 'heading', heightRem: 2 }, { key: 'a', heightRem: 4 }, { key: 'b', heightRem: 4 }], REM_PX)).toEqual([
    { key: 'heading', top: 0, height: 32 },
    { key: 'a', top: 32, height: 64 },
    { key: 'b', top: 96, height: 64 },
  ]);
});

test('only the rows in range are drawn, and gaps keep the full height of the list', () => {
  const slices = sliceRows(positions(1000), { top: 10 * ROW_PX, bottom: 12 * ROW_PX }, null);
  expect(slices).toEqual([
    { kind: 'gap', height: 10 * ROW_PX },
    { kind: 'row', index: 10 },
    { kind: 'row', index: 11 },
    { kind: 'gap', height: 988 * ROW_PX },
  ]);
});

test('the pinned row stays drawn however far away it is', () => {
  const slices = sliceRows(positions(100), { top: 50 * ROW_PX, bottom: 51 * ROW_PX }, 'row-2');
  expect(slices).toEqual([
    { kind: 'gap', height: 2 * ROW_PX },
    { kind: 'row', index: 2 },
    { kind: 'gap', height: 47 * ROW_PX },
    { kind: 'row', index: 50 },
    { kind: 'gap', height: 49 * ROW_PX },
  ]);
});

test('a short list has no gaps', () => {
  expect(sliceRows(positions(3), drawnRange({ top: 0, bottom: 800 }), null)).toHaveLength(3);
});

test('the drawn range reaches past the visible one and holds still over small scrolls', () => {
  const range = drawnRange({ top: 1000, bottom: 1800 });
  expect(range.top).toBeLessThanOrEqual(1000 - ROW_PX);
  expect(range.bottom).toBeGreaterThanOrEqual(1800 + ROW_PX);
  expect(drawnRange({ top: 1010, bottom: 1810 })).toEqual(range);
});
