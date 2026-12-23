import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import type { StatTileDef } from '@/lib/statTiles';

interface OverviewStatProps {
  def: StatTileDef;
  // Null while loading.
  value: number | null;
}

const NEUTRAL_BADGE = 'bg-muted-foreground/70';
// Dark mode's text tones are too light to carry the badge's white icon.
const BADGE_TONES: Record<NonNullable<StatTileDef['tone']>, string> = {
  highlight: 'bg-active',
  warning: 'bg-warning dark:bg-amber-600',
  destructive: 'bg-destructive dark:bg-red-600',
};

const CELL = 'relative flex items-center justify-between gap-2 px-3 py-2.5 @xl:flex-col @xl:items-start @xl:gap-2.5 @xl:p-4';
// Inset hairlines between cells: a cross in the two-column layout, uprights only in the four-column one.
const UPRIGHT = 'before:absolute before:inset-y-2.5 before:left-0 before:w-px before:bg-border odd:before:hidden @xl:before:inset-y-4 @xl:not-first:before:block';
const CROSSBAR = 'after:absolute after:inset-x-3 after:top-0 after:h-px after:bg-border nth-[-n+2]:after:hidden @xl:after:hidden';

export function OverviewStat({ def, value }: OverviewStatProps) {
  const Icon = def.icon;
  return (
    <div className={cn(CELL, UPRIGHT, CROSSBAR)}>
      <dt className="flex min-w-0 items-center gap-2 text-sm font-medium text-muted-foreground">
        <span className={cn('hidden size-6 shrink-0 items-center justify-center rounded-full text-white @xs:flex', def.tone && value ? BADGE_TONES[def.tone] : NEUTRAL_BADGE)} aria-hidden="true">
          <Icon className="size-3.5" strokeWidth={2.25} />
        </span>
        <span className="truncate">{def.label}</span>
      </dt>
      <dd className={cn('text-xl leading-none font-semibold tracking-tight tabular-nums @xl:text-[2rem]', value === 0 && 'text-muted-foreground')}>
        {value ?? <Skeleton className="h-[1em] w-[1.5em] bg-foreground/10" />}
      </dd>
    </div>
  );
}
