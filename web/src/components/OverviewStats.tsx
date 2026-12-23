import { Button } from '@/components/ui/button';
import { STAT_TILES, tileValue, type StatKey } from '@/lib/statTiles';
import { OverviewStat } from './OverviewStat';
import { useOverviewStats } from '@/lib/useStats';

const OVERVIEW_KEYS: StatKey[] = ['monitoredCount', 'activeBlocks', 'totalFlaggedDeleted', 'totalClassifierErrors'];

export function OverviewStats() {
  const { stats, loading, error, refresh } = useOverviewStats();

  if (error && !stats) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
        <span className="truncate">{error}</span>
        <Button variant="outline" size="sm" onClick={refresh}>
          Retry
        </Button>
      </div>
    );
  }

  if (!stats && !loading) return null;

  return (
    <div className="@container">
      <dl className="grid grid-cols-2 rounded-2xl bg-group @xl:grid-cols-4" aria-busy={!stats}>
        {OVERVIEW_KEYS.map((key) => (
          <OverviewStat key={key} def={STAT_TILES[key]} value={stats && tileValue(stats, key)} />
        ))}
      </dl>
      {error && <p className="mt-1.5 px-4 text-xs text-muted-foreground">Showing last known values. {error}</p>}
    </div>
  );
}
