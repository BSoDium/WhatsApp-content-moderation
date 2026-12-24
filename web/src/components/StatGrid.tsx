import { STAT_TILES, tileValue, type StatKey } from '@/lib/statTiles';
import type { Stats } from '@/lib/types';
import { StatTile } from './StatTile';

// On the Contacts and the Activity page alike, in this order, so that they stay where they are from one to the other.
const SHARED_KEYS: StatKey[] = ['monitoredCount', 'activeBlocks', 'totalFlaggedDeleted', 'totalClassifierErrors'];

/** The tiles that the Contacts and Activity pages have in common. */
export function StatGrid({ stats }: { stats: Stats | null }) {
  return (
    <dl className="grid grid-cols-2 gap-2 @xl:grid-cols-4 @xl:gap-3" aria-busy={!stats}>
      {SHARED_KEYS.map((key) => (
        <StatTile key={key} def={STAT_TILES[key]} value={stats && tileValue(stats, key)} shared />
      ))}
    </dl>
  );
}
