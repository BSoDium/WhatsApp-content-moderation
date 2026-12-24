/** Returns `next` with every item that says the same as before swapped for the previous object, so memoized rows skip a refresh that didn't touch them. */
export function reuseUnchanged<T extends { id: string }>(previous: T[], next: T[]): T[] {
  const previousById = new Map(previous.map((item) => [item.id, item]));
  const merged = next.map((item) => {
    const before = previousById.get(item.id);
    // Both come from the same endpoint, which always writes its fields in the same order.
    return before && JSON.stringify(before) === JSON.stringify(item) ? before : item;
  });
  const sameList = merged.length === previous.length && merged.every((item, index) => item === previous[index]);
  return sameList ? previous : merged;
}
