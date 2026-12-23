import { expect, test } from 'vitest';
import { titleBarRowInsets, titleBarRowTop } from './titleBar';

const MAC = { x: 80, width: 1160, height: 40 };
const WINDOWS = { x: 0, width: 1100, height: 33 };

test('the row is centred on the bar, and keeps a small margin in a thin one', () => {
  expect(titleBarRowTop(MAC)).toBe(4);
  expect(titleBarRowTop({ ...MAC, height: 52 })).toBe(10);
  expect(titleBarRowTop(WINDOWS)).toBe(4);
});

test('only the ends that would run under the window buttons move in', () => {
  expect(titleBarRowInsets(MAC, 32, 1248)).toEqual({ left: 56, right: 16 });
  expect(titleBarRowInsets(WINDOWS, 32, 1248)).toEqual({ left: 0, right: 156 });
  expect(titleBarRowInsets(MAC, 200, 900)).toEqual({ left: 0, right: 0 });
});
