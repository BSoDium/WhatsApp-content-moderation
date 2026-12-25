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
const RING_SIZE = 'size-18 text-base @min-[18rem]:size-26 @min-[18rem]:text-xl @min-[24rem]:size-16 @min-[24rem]:text-sm';

/** As tall as a `StatTile` once its legend takes two columns, or four with each count under its name in the widest cards. */
export function CategoriesCard({ byCategory, className }: CategoriesCardProps) {
  const [highlighted, setHighlighted] = useState<number | null>(null);
  const slices = topCategories(byCategory ?? [], SLICE_TONES.length);

  return (
    <section className={cn('@container rounded-2xl bg-group p-3', className)} aria-busy={!byCategory}>
      <div className="flex items-center justify-between gap-5 pr-1 @min-[24rem]:justify-start">
        {byCategory ? <CategoryDonut slices={slices} highlighted={highlighted} onHighlight={setHighlighted} className={RING_SIZE} /> : <Skeleton className={cn('shrink-0 rounded-full bg-foreground/10', RING_SIZE)} />}
        <div className="min-w-0 @min-[24rem]:flex-1">
          <h2 className="truncate text-[0.9375rem] leading-5 font-medium text-muted-foreground">Most flagged categories</h2>
          {byCategory && slices.length === 0 && <p className="mt-1 text-sm">Nothing flagged yet</p>}
          <ul className="mt-1 grid gap-x-6 text-sm leading-5 @min-[24rem]:grid-flow-col @min-[24rem]:grid-cols-[repeat(2,auto)] @min-[24rem]:grid-rows-2 @min-[40rem]:grid-flow-row @min-[40rem]:grid-cols-[repeat(4,auto)] @min-[40rem]:grid-rows-1 @min-[40rem]:justify-between">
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
                className={cn('flex min-w-0 items-center gap-2 transition-opacity @min-[40rem]:grid @min-[40rem]:grid-cols-[auto_minmax(0,1fr)] @min-[40rem]:gap-y-0', highlighted !== null && highlighted !== index && 'opacity-50')}
              >
                <span className={cn('size-2 shrink-0 rounded-full bg-current', SLICE_TONES[index])} aria-hidden="true" />
                <span className="truncate" title={label}>
                  {label}
                </span>
                <span className="ml-auto pl-2 tabular-nums text-muted-foreground @min-[40rem]:col-start-2 @min-[40rem]:ml-0 @min-[40rem]:pl-0">{count}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
