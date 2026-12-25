import { STAT_TILES, tileValue, type StatKey } from '@/lib/statTiles';
import { CategoriesCard } from './CategoriesCard';
import { StatGrid } from './StatGrid';
import { StatTile } from './StatTile';
import type { Stats } from '@/lib/types';

const ACTIVITY_KEYS: StatKey[] = ['totalWarningsSent', 'totalLogged'];

/** Two rows on one grid: the second has the columns and gaps of `StatGrid`, with the categories across two of them. */
export function StatsCards({ stats }: { stats: Stats | null }) {
  return (
    <div className="@container flex-none">
      <StatGrid stats={stats} />
      <div className="mt-2 grid animate-in grid-cols-2 gap-2 duration-200 fade-in-0 @xl:mt-3 @xl:grid-cols-4 @xl:gap-3">
        <dl className="col-span-2 grid grid-cols-subgrid" aria-busy={!stats}>
          {ACTIVITY_KEYS.map((key) => (
            <StatTile key={key} def={STAT_TILES[key]} value={stats && tileValue(stats, key)} />
          ))}
        </dl>
        <CategoriesCard byCategory={stats && stats.byCategory} className="col-span-2" />
      </div>
    </div>
  );
}
