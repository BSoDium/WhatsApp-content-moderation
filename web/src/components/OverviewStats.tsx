import { Button } from '@/components/ui/button';
import type { Stats } from '@/lib/types';
import { StatGrid } from './StatGrid';

interface OverviewStatsProps {
  // Null while loading. Kept when a later refresh fails.
  stats: Stats | null;
  error: string | null;
  onRetry: () => void;
}

export function OverviewStats({ stats, error, onRetry }: OverviewStatsProps) {
  if (error && !stats) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
        <span className="truncate">{error}</span>
        <Button variant="outline" size="sm" onClick={onRetry}>
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div className="@container">
      <StatGrid stats={stats} />
      {error && <p className="mt-1.5 px-4 text-xs text-muted-foreground">Showing last known values. {error}</p>}
    </div>
  );
}
