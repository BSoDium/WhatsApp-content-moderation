import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface StrikeCounterProps {
  icon: LucideIcon;
  label: string;
  count: number;
  limit: number;
}

// Past this many, dots stop being countable at a glance and the row runs out of room.
const MAX_DOTS = 5;

export function StrikeCounter({ icon: Icon, label, count, limit }: StrikeCounterProps) {
  const description = `${label}: ${count} of ${limit}`;
  const filled = count >= limit ? 'bg-destructive' : 'bg-warning';
  return (
    <span role="img" aria-label={description} title={description} className="inline-flex h-5 items-center gap-1.5 text-xs text-group-muted-foreground tabular-nums">
      <Icon className="size-3.5" aria-hidden="true" />
      {limit <= MAX_DOTS ? (
        <span className="flex gap-1">
          {Array.from({ length: limit }, (_, i) => (
            <span key={i} className={cn('size-1.5 rounded-full', i < count ? filled : 'bg-foreground/15')} />
          ))}
        </span>
      ) : (
        <span className={cn(count >= limit && 'font-medium text-red-700 dark:text-destructive')}>
          {count}/{limit}
        </span>
      )}
    </span>
  );
}
