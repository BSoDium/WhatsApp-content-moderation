import { cn } from '@/lib/utils';
import { ringSlicePath } from '@/lib/ringSlice';
import { SLICE_TONES } from '@/lib/sliceTones';
import type { CategorySlice } from '@/lib/topCategories';

interface CategoryDonutProps {
  // Null while loading.
  slices: CategorySlice[] | null;
  highlighted: number | null;
  onHighlight: (index: number | null) => void;
  // Its size, and the font size of the number in the middle.
  className?: string;
}

const SIZE = 64;
const STROKE = 6;
const CENTER = SIZE / 2;
const MIDDLE_RADIUS = (SIZE - STROKE) / 2;
const TURN = 2 * Math.PI;
const GAP_ANGLE = 2 / MIDDLE_RADIUS;
const MIN_ANGLE = 1.5 / MIDDLE_RADIUS;

const COUNT_FORMAT = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
const SHARE_FORMAT = new Intl.NumberFormat('en', { style: 'percent' });

/** The total sits in the middle and gives way to a slice's share while that slice is highlighted. The legend beside it carries the values, so this is hidden from screen readers. */
export function CategoryDonut({ slices: loadedSlices, highlighted, onHighlight, className }: CategoryDonutProps) {
  const slices = loadedSlices ?? [];
  const total = slices.reduce((sum, { count }) => sum + count, 0);
  const active = highlighted === null ? undefined : slices[highlighted];

  return (
    <div className={cn('relative size-16 shrink-0 text-sm', !loadedSlices && 'animate-pulse', className)} aria-hidden="true">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="size-full">
        {slices.length < 2 && <circle cx={CENTER} cy={CENTER} r={MIDDLE_RADIUS} fill="none" strokeWidth={STROKE} className={cn('stroke-current', slices.length === 0 ? 'text-foreground/10' : SLICE_TONES[0])} />}
        {slices.length > 1 &&
          slices.map(({ label, share }, index) => {
            const startAngle = slices.slice(0, index).reduce((sum, slice) => sum + slice.share, 0) * TURN + GAP_ANGLE / 2;
            const endAngle = startAngle + Math.max(share * TURN - GAP_ANGLE, MIN_ANGLE);
            return (
              <path
                key={label}
                d={ringSlicePath({ center: CENTER, outerRadius: CENTER, innerRadius: CENTER - STROKE, startAngle, endAngle })}
                onPointerEnter={() => onHighlight(index)}
                onPointerLeave={() => onHighlight(null)}
                className={cn('fill-current transition-opacity', SLICE_TONES[index], active && highlighted !== index && 'opacity-30')}
              />
            );
          })}
      </svg>
      <span className="pointer-events-none absolute inset-0 flex items-center justify-center font-semibold tracking-tight">
        {loadedSlices && (active ? SHARE_FORMAT.format(active.share) : COUNT_FORMAT.format(total))}
      </span>
    </div>
  );
}
