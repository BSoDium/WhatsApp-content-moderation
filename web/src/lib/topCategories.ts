import { formatCategory } from './activity';
import type { Stats } from './types';

export interface CategorySlice {
  label: string;
  count: number;
  // Of every flagged message, from 0 to 1.
  share: number;
}

const OTHER_LABEL = 'Other';

// The classifier writes categories freely, so one can come back as "guilt_tripping", "guilt-tripping" and "Guilt tripping".
function spellingKey(category: string): string {
  return category.trim().toLowerCase().replace(/[\s_-]+/g, ' ');
}

/** The largest categories first, spelling variants merged, and whatever is past `maxSlices` summed into a last "Other". */
export function topCategories(byCategory: Stats['byCategory'], maxSlices: number): CategorySlice[] {
  const merged = new Map<string, { label: string; count: number }>();
  for (const { category, count } of [...byCategory].sort((a, b) => b.count - a.count)) {
    const key = spellingKey(category);
    const known = merged.get(key);
    if (known) known.count += count;
    else merged.set(key, { label: formatCategory(category), count });
  }

  const ranked = [...merged.values()].sort((a, b) => b.count - a.count);
  const total = ranked.reduce((sum, { count }) => sum + count, 0);
  const kept = ranked.length > maxSlices ? ranked.slice(0, maxSlices - 1) : ranked;
  const rest = total - kept.reduce((sum, { count }) => sum + count, 0);
  const slices = rest > 0 ? [...kept, { label: OTHER_LABEL, count: rest }] : kept;
  return slices.map((slice) => ({ ...slice, share: slice.count / total }));
}
