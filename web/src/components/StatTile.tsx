import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import type { StatTileDef } from '@/lib/statTiles';

interface StatTileProps {
  def: StatTileDef;
  // Null while loading.
  value: number | null;
  // Also on another page: `useTileGlide` finds it there by this.
  shared?: boolean;
}

const NEUTRAL_BADGE = 'bg-neutral-400 dark:bg-neutral-500';
const BADGE_TONES: Record<NonNullable<StatTileDef['tone']>, string> = {
  highlight: 'bg-active',
  warning: 'bg-orange-500',
  destructive: 'bg-red-500',
};

/** Laid out like a Reminders tile: badge and label share the left edge, and the number sits opposite the badge. In a taller row the label keeps to the bottom. */
export function StatTile({ def, value, shared = false }: StatTileProps) {
  const Icon = def.icon;
  return (
    <div data-shared-tile={shared ? def.key : undefined} className="relative flex flex-col rounded-2xl bg-group p-3">
      <dt className="flex flex-1 flex-col justify-between gap-2 text-[0.9375rem] leading-5 font-medium text-muted-foreground">
        <span className={cn('flex size-9 items-center justify-center rounded-full text-white transition-colors duration-300', def.tone && value ? BADGE_TONES[def.tone] : NEUTRAL_BADGE)} aria-hidden="true">
          <Icon className="size-5" strokeWidth={2.25} />
        </span>
        <span className="truncate">{def.label}</span>
      </dt>
      <dd className={cn('absolute top-3 right-4 text-3xl leading-9 font-semibold tracking-tight tabular-nums', value === 0 && 'text-muted-foreground')}>
        {value ?? <Skeleton className="mt-1 h-7 w-10 bg-foreground/10" />}
      </dd>
    </div>
  );
}
