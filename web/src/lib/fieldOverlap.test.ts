import { expect, test } from 'vitest';
import { fieldOverlap } from './fieldOverlap';

const view = { viewTop: 0, viewBottom: 500, focusY: null };

test('a field above the keyboard stays where it is', () => {
  expect(fieldOverlap({ ...view, top: 300, bottom: 340 })).toBe(0);
});

test('a field behind the keyboard moves up to just above it', () => {
  expect(fieldOverlap({ ...view, top: 600, bottom: 640 })).toBe(156);
});

test('something too tall to fit keeps its start on screen', () => {
  expect(fieldOverlap({ ...view, top: 200, bottom: 900 })).toBe(144);
});

test('in a tall text the tapped line decides', () => {
  const tall = { ...view, top: -300, bottom: 900 };
  expect(fieldOverlap({ ...tall, focusY: 200 })).toBe(0);
  expect(fieldOverlap({ ...tall, focusY: 600 })).toBe(132);
});
