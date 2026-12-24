import { STAT_TILES, tileValue, type StatKey } from '@/lib/statTiles';
import { StatGrid } from './StatGrid';
import { StatTile } from './StatTile';
import { formatCategory } from '@/lib/activity';
import type { Stats } from '@/lib/types';

const ACTIVITY_KEYS: StatKey[] = ['totalWarningsSent', 'totalLogged'];
const MAX_CATEGORIES = 5;

export function StatsCards({ stats }: { stats: Stats | null }) {
  const topCategories = stats?.byCategory.slice(0, MAX_CATEGORIES) ?? [];
  const maxCount = topCategories[0]?.count ?? 0;

  return (
    <div className="@container flex-none">
      <StatGrid stats={stats} />
      <div className="mt-2 grid animate-in gap-6 duration-200 fade-in-0 @xl:mt-3 @min-[75rem]:grid-cols-2 @min-[75rem]:gap-3">
        <dl className="grid grid-cols-2 content-start gap-2 @xl:gap-3 @min-[75rem]:grid-cols-1" aria-busy={!stats}>
          {ACTIVITY_KEYS.map((key) => (
            <StatTile key={key} def={STAT_TILES[key]} value={stats && tileValue(stats, key)} />
          ))}
        </dl>

        {topCategories.length > 0 && (
          <section>
            <h2 className="px-4 pb-2 font-semibold">Most flagged categories</h2>
            <ul className="space-y-2 rounded-2xl bg-group p-4">
              {topCategories.map((entry) => (
                <li key={entry.category} className="flex items-center gap-3 text-sm">
                  <span className="w-32 shrink-0 truncate">{formatCategory(entry.category)}</span>
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-foreground/10">
                    <span className="block h-full rounded-full bg-foreground/60" style={{ width: `${maxCount ? (entry.count / maxCount) * 100 : 0}%` }} />
                  </span>
                  <span className="w-8 shrink-0 text-right tabular-nums text-muted-foreground">{entry.count}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
