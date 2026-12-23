export interface RowPosition {
  key: string;
  top: number;
  height: number;
}

export interface RowMove {
  key: string;
  // 'slide' rows start `offset` px away from where they now are; 'appear' rows fade in where they are.
  kind: 'slide' | 'appear';
  offset: number;
}

export interface ReorderPlan {
  // How far to scroll so that the rows being read stay where they are.
  scrollBy: number;
  moves: RowMove[];
}

// Keys that kept their order relative to each other: the longest increasing subsequence of previous indexes.
function keysInOrder(keys: string[], previousIndex: Map<string, number>): Set<string> {
  const known = keys.filter((key) => previousIndex.has(key));
  const tails: number[] = [];
  const before: number[] = [];
  known.forEach((key, i) => {
    const value = previousIndex.get(key)!;
    let low = 0;
    let high = tails.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (previousIndex.get(known[tails[middle]])! < value) low = middle + 1;
      else high = middle;
    }
    before[i] = low > 0 ? tails[low - 1] : -1;
    tails[low] = i;
  });

  const kept = new Set<string>();
  for (let i = tails.at(-1) ?? -1; i !== -1; i = before[i]) kept.add(known[i]);
  return kept;
}

/**
 * Works out how a list gets from one order to the next with the least motion:
 * a row that changed rank appears in its new place, and the ones it passed
 * slide to make room. `view` is the visible part of the list, in the list's own
 * coordinates; once its first item is out of view, the scroll position follows
 * the rows being read instead.
 */
export function planReorder(previous: RowPosition[], next: RowPosition[], view: { top: number; bottom: number }): ReorderPlan {
  const previousByKey = new Map(previous.map((row) => [row.key, row]));
  const kept = keysInOrder(
    next.map((row) => row.key),
    new Map(previous.map((row, index) => [row.key, index])),
  );

  const scrolledIntoList = previous.length > 0 && view.top >= previous[0].top + previous[0].height;
  const nextByKey = new Map(next.map((row) => [row.key, row]));
  const anchor = scrolledIntoList ? previous.find((row) => kept.has(row.key) && row.top >= view.top && row.top < view.bottom) : undefined;
  const scrollBy = anchor ? nextByKey.get(anchor.key)!.top - anchor.top : 0;

  const isVisible = (top: number, height: number) => top + height > view.top && top < view.bottom;
  const moves: RowMove[] = [];
  for (const row of next) {
    const from = previousByKey.get(row.key);
    const top = row.top - scrollBy;
    if (!from || !kept.has(row.key)) {
      if (isVisible(top, row.height)) moves.push({ key: row.key, kind: 'appear', offset: 0 });
      continue;
    }
    const offset = from.top - top;
    if (offset !== 0 && (isVisible(top, row.height) || isVisible(from.top, from.height))) moves.push({ key: row.key, kind: 'slide', offset });
  }
  return { scrollBy, moves };
}
