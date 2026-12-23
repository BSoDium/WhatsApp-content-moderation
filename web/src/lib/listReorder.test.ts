import { expect, test } from 'vitest';
import { planReorder, type RowPosition } from './listReorder';

const ROW_PX = 64;

function rows(order: string): RowPosition[] {
  return [...order].map((key, index) => ({ key, top: index * ROW_PX, height: ROW_PX }));
}

test('a contact moving to the top appears there while the ones it passed make room', () => {
  const plan = planReorder(rows('abcde'), rows('dabce'), { top: -300, bottom: 1000 });

  expect(plan.scrollBy).toBe(0);
  expect(plan.moves).toEqual([
    { key: 'd', kind: 'appear', offset: 0 },
    { key: 'a', kind: 'slide', offset: -ROW_PX },
    { key: 'b', kind: 'slide', offset: -ROW_PX },
    { key: 'c', kind: 'slide', offset: -ROW_PX },
  ]);
});

test('nothing being read moves when a contact from below goes above it', () => {
  const plan = planReorder(rows('abcdefgh'), rows('habcdefg'), { top: 2 * ROW_PX, bottom: 5 * ROW_PX });

  expect(plan).toEqual({ scrollBy: ROW_PX, moves: [] });
});

test('the scroll position does not follow the contact that moved, even when it was the first one in view', () => {
  const plan = planReorder(rows('abcdefgh'), rows('cabdefgh'), { top: 2 * ROW_PX, bottom: 5 * ROW_PX });

  expect(plan.scrollBy).toBe(0);
  expect(plan.moves).toEqual([{ key: 'b', kind: 'slide', offset: -ROW_PX }]);
});

test('rows close up over a removed one, and a new one appears', () => {
  const plan = planReorder(rows('abc'), rows('acx'), { top: 0, bottom: 1000 });

  expect(plan.moves).toEqual([
    { key: 'c', kind: 'slide', offset: ROW_PX },
    { key: 'x', kind: 'appear', offset: 0 },
  ]);
});

test('an unchanged order plans nothing', () => {
  expect(planReorder(rows('abc'), rows('abc'), { top: 0, bottom: 1000 })).toEqual({ scrollBy: 0, moves: [] });
});
