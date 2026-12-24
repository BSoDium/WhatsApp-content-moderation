import { expect, test } from 'vitest';
import { openingScrollTop } from './pageScroll';

const TILES_END = 300;

test('tiles in view on both pages stay where they are', () => {
  expect(openingScrollTop({ leaving: 60, saved: 0, sharesTiles: true, tilesEnd: TILES_END })).toBe(60);
  expect(openingScrollTop({ leaving: 0, saved: 60, sharesTiles: true, tilesEnd: TILES_END })).toBe(0);
});

test('a page opens at its top once the tiles were scrolled away', () => {
  expect(openingScrollTop({ leaving: 2000, saved: 0, sharesTiles: true, tilesEnd: TILES_END })).toBe(0);
});

test('the contact list comes back where it was left', () => {
  expect(openingScrollTop({ leaving: 40, saved: 2000, sharesTiles: true, tilesEnd: TILES_END })).toBe(2000);
});

test('pages without the tiles start at their top', () => {
  expect(openingScrollTop({ leaving: 60, saved: 0, sharesTiles: false, tilesEnd: TILES_END })).toBe(0);
});
