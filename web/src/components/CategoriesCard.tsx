import { useState } from 'react';
import { CategoryDonut } from './CategoryDonut';
import { Skeleton } from '@/components/ui/skeleton';
import { SLICE_TONES } from '@/lib/sliceTones';
import { topCategories } from '@/lib/topCategories';
import { cn } from '@/lib/utils';
import type { Stats } from '@/lib/types';

interface CategoriesCardProps {
  // Null while loading.
  byCategory: Stats['byCategory'] | null;
  className?: string;
}

// As tall as the text beside it: four legend rows in a narrow card, two in a wide one. The narrowest phones need the width for the names.
const RING_SIZE = 'size-18 text-base @min-[19rem]:size-26 @min-[19rem]:text-xl @min-[26rem]:size-16 @min-[26rem]:text-sm';

// In a wide card the legend starts and ends where the content of the tile above its right half does.
const LEGEND_WIDTH = '@min-[42rem]:w-[calc(50cqw-1.375rem)]';

/** As tall as a `StatTile` when it is wide enough for its legend to take two columns. */
export function CategoriesCard({ byCategory, className }: CategoriesCardProps) {
  const [highlighted, setHighlighted] = useState<number | null>(null);
  const slices = topCategories(byCategory ?? [], SLICE_TONES.length);

  return (
    <section className={cn('@container rounded-2xl bg-group p-3', className)} aria-busy={!byCategory}>
      <div className="flex items-center justify-between gap-3 pr-1 @min-[19rem]:gap-5">
        {byCategory ? <CategoryDonut slices={slices} highlighted={highlighted} onHighlight={setHighlighted} className={RING_SIZE} /> : <Skeleton className={cn('shrink-0 rounded-full bg-foreground/10', RING_SIZE)} />}
        <div className={cn('min-w-0', LEGEND_WIDTH)}>
          <h2 className="truncate text-[0.9375rem] leading-5 font-medium text-muted-foreground">Most flagged categories</h2>
          {byCategory && slices.length === 0 && <p className="mt-1 text-sm">Nothing flagged yet</p>}
          <ul className="mt-1 grid gap-x-6 text-sm leading-5 @min-[26rem]:grid-flow-col @min-[26rem]:grid-cols-[repeat(2,auto)] @min-[26rem]:grid-rows-2">
            {!byCategory &&
              SLICE_TONES.map((tone) => (
                <li key={tone} className="flex h-5 items-center">
                  <Skeleton className="h-3 w-28 bg-foreground/10" />
                </li>
              ))}
            {slices.map(({ label, count }, index) => (
              <li
                key={label}
                onPointerEnter={() => setHighlighted(index)}
                onPointerLeave={() => setHighlighted(null)}
                className={cn('flex min-w-0 items-center gap-2 transition-opacity', highlighted !== null && highlighted !== index && 'opacity-50')}
              >
                <span className={cn('size-2 shrink-0 rounded-full bg-current', SLICE_TONES[index])} aria-hidden="true" />
                <span className="truncate" title={label}>
                  {label}
                </span>
                <span className="ml-auto pl-2 tabular-nums text-muted-foreground">{count}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
