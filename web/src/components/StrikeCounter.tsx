import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface StrikeCounterProps {
  icon: LucideIcon;
  label: string;
  count: number;
  limit: number;
  size?: 'sm' | 'lg';
}

const SIZES = {
  sm: { root: 'h-5 gap-1.5 text-xs', icon: 'size-3.5', dots: 'gap-1', dot: 'size-1.5' },
  lg: { root: 'h-6 gap-2 text-sm', icon: 'size-5', dots: 'gap-1.5', dot: 'size-2.5' },
};

// Past this many, dots stop being countable at a glance and the row runs out of room.
const MAX_DOTS = 5;

export function StrikeCounter({ icon: Icon, label, count, limit, size = 'sm' }: StrikeCounterProps) {
  const description = `${label}: ${count} of ${limit}`;
  const filled = count >= limit ? 'bg-destructive' : 'bg-warning';
  const sizes = SIZES[size];
  return (
    <span role="img" aria-label={description} title={description} className={cn('inline-flex items-center text-group-muted-foreground tabular-nums', sizes.root)}>
      <Icon className={sizes.icon} aria-hidden="true" />
      {limit <= MAX_DOTS ? (
        <span className={cn('flex', sizes.dots)}>
          {Array.from({ length: limit }, (_, i) => (
            <span key={i} className={cn('rounded-full', sizes.dot, i < count ? filled : 'bg-foreground/15')} />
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
