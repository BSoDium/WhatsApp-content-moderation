import { expect, test } from 'vitest';
import { isFindShortcut } from './findShortcut';

const F = { key: 'f', metaKey: false, ctrlKey: false, altKey: false, shiftKey: false };

test('Command+F on a Mac, where Control+F moves the caret', () => {
  expect(isFindShortcut({ ...F, metaKey: true }, 'MacIntel')).toBe(true);
  expect(isFindShortcut({ ...F, ctrlKey: true }, 'MacIntel')).toBe(false);
});

test('Control+F elsewhere, with caps lock too', () => {
  expect(isFindShortcut({ ...F, ctrlKey: true }, 'Win32')).toBe(true);
  expect(isFindShortcut({ ...F, key: 'F', ctrlKey: true }, 'Linux x86_64')).toBe(true);
  expect(isFindShortcut({ ...F, metaKey: true }, 'Win32')).toBe(false);
});

test('other combinations are left alone', () => {
  expect(isFindShortcut(F, 'Win32')).toBe(false);
  expect(isFindShortcut({ ...F, ctrlKey: true, shiftKey: true }, 'Win32')).toBe(false);
  expect(isFindShortcut({ ...F, key: 'g', ctrlKey: true }, 'Win32')).toBe(false);
});
