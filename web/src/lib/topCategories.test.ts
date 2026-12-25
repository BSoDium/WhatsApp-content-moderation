import { describe, expect, it } from 'vitest';
import { topCategories } from './topCategories';

describe('topCategories', () => {
  it('merges the spellings of one category under the most common one', () => {
    const slices = topCategories(
      [
        { category: 'harassment', count: 96 },
        { category: 'insult', count: 10 },
        { category: 'guilt-tripping', count: 9 },
        { category: 'guilt_tripping', count: 2 },
      ],
      4,
    );
    expect(slices.map(({ label, count }) => [label, count])).toEqual([
      ['Harassment', 96],
      ['Guilt-tripping', 11],
      ['Insult', 10],
    ]);
  });

  it('sums what does not fit into a last slice, and the shares cover everything', () => {
    const slices = topCategories(
      ['a', 'b', 'c', 'd', 'e'].map((category, index) => ({ category, count: 5 - index })),
      4,
    );
    expect(slices.map(({ label, count }) => [label, count])).toEqual([
      ['A', 5],
      ['B', 4],
      ['C', 3],
      ['Other', 3],
    ]);
    expect(slices.reduce((sum, { share }) => sum + share, 0)).toBeCloseTo(1);
  });

  it('gives nothing when nothing was flagged', () => {
    expect(topCategories([], 4)).toEqual([]);
  });
});
