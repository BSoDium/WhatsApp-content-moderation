import { afterEach, expect, test } from 'vitest';
import { placeOf } from './readingPlace';

const ROW_PX = 100;
const VIEW = { top: 0, bottom: 250 };

function at(element: HTMLElement, top: number, bottom: number) {
  element.getBoundingClientRect = () => ({ top, bottom }) as DOMRect;
}

// A scroller showing five rows, scrolled by `scrolled`.
function list(scrolled: number) {
  const scroller = document.createElement('div');
  scroller.style.overflowY = 'auto';
  at(scroller, VIEW.top, VIEW.bottom);
  const root = document.createElement('div');
  scroller.append(root);
  for (let i = 0; i < 5; i++) {
    const row = document.createElement('div');
    row.dataset.place = '';
    row.id = `row-${i}`;
    at(row, i * ROW_PX - scrolled, (i + 1) * ROW_PX - scrolled);
    root.append(row);
  }
  document.body.append(scroller);
  return { root, scroller };
}

const idsOf = (root: HTMLElement, covered = 0) => placeOf(root, covered)?.rows.map(({ element }) => element.id);

afterEach(() => document.body.replaceChildren());

test('nothing is held while the first row is in view', () => {
  expect(placeOf(list(0).root, 0)).toBeNull();
});

test('holds the first whole row in view, and falls back on the others', () => {
  const { root, scroller } = list(150);
  expect(idsOf(root)).toEqual(['row-2', 'row-3', 'row-1']);
  expect(placeOf(root, 0)?.scroller).toBe(scroller);
});

test('a bar over the top hides the rows under it', () => {
  expect(idsOf(list(0).root, 44)).toEqual(['row-1', 'row-2', 'row-0']);
});
