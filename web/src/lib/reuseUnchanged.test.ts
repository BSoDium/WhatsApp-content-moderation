import { expect, test } from 'vitest';
import { reuseUnchanged } from './reuseUnchanged';

test('keeps the previous list when a refresh brings nothing new', () => {
  const previous = [{ id: 'a', strikes: { count: 1 } }, { id: 'b', strikes: { count: 0 } }];
  expect(reuseUnchanged(previous, structuredClone(previous))).toBe(previous);
});

test('replaces only the items that changed', () => {
  const previous = [{ id: 'a', strikes: { count: 1 } }, { id: 'b', strikes: { count: 0 } }];
  const next = [{ id: 'a', strikes: { count: 2 } }, { id: 'b', strikes: { count: 0 } }];
  const merged = reuseUnchanged(previous, next);
  expect(merged).toEqual(next);
  expect(merged[0]).toBe(next[0]);
  expect(merged[1]).toBe(previous[1]);
});

test('follows the new order, additions and removals', () => {
  const previous = [{ id: 'a' }, { id: 'b' }];
  expect(reuseUnchanged(previous, [{ id: 'b' }, { id: 'a' }])).toEqual([{ id: 'b' }, { id: 'a' }]);
  expect(reuseUnchanged(previous, [{ id: 'c' }, { id: 'a' }])).toEqual([{ id: 'c' }, { id: 'a' }]);
  expect(reuseUnchanged(previous, [{ id: 'a' }])).toEqual([{ id: 'a' }]);
});
