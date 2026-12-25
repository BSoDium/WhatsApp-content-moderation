import { cn } from '@/lib/utils';
import { SLICE_TONES } from '@/lib/sliceTones';
import type { CategorySlice } from '@/lib/topCategories';

interface CategoryDonutProps {
  slices: CategorySlice[];
  highlighted: number | null;
  onHighlight: (index: number | null) => void;
}

const SIZE = 64;
const STROKE = 9;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const GAP = 2;
const MIN_ARC = 1.5;

const COUNT_FORMAT = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
const SHARE_FORMAT = new Intl.NumberFormat('en', { style: 'percent' });

/** The total sits in the middle and gives way to a slice's share while that slice is highlighted. The legend beside it carries the values, so this is hidden from screen readers. */
export function CategoryDonut({ slices, highlighted, onHighlight }: CategoryDonutProps) {
  const total = slices.reduce((sum, { count }) => sum + count, 0);
  const gap = slices.length > 1 ? GAP : 0;
  const active = highlighted === null ? undefined : slices[highlighted];

  return (
    <div className="relative size-16 shrink-0" aria-hidden="true">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="size-full -rotate-90" fill="none" strokeWidth={STROKE}>
        {slices.length === 0 && <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} className="stroke-foreground/10" />}
        {slices.map(({ label, share }, index) => {
          const start = slices.slice(0, index).reduce((sum, slice) => sum + slice.share, 0) * CIRCUMFERENCE;
          const arc = Math.max(share * CIRCUMFERENCE - gap, MIN_ARC);
          return (
            <circle
              key={label}
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={RADIUS}
              strokeDasharray={`${arc} ${CIRCUMFERENCE - arc}`}
              strokeDashoffset={-start}
              pointerEvents="stroke"
              onPointerEnter={() => onHighlight(index)}
              onPointerLeave={() => onHighlight(null)}
              className={cn('stroke-current transition-opacity', SLICE_TONES[index], active && highlighted !== index && 'opacity-30')}
            />
          );
        })}
      </svg>
      <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm font-semibold tracking-tight">
        {active ? SHARE_FORMAT.format(active.share) : COUNT_FORMAT.format(total)}
      </span>
    </div>
  );
}
