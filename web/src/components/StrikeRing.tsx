import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface StrikeRingProps {
  count: number;
  limit: number;
  icon: LucideIcon;
}

const SIZE = 40;
const STROKE = 3.5;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const GAP = 3.5;
// Past this many, segments stop being countable and the ring is one arc.
const MAX_SEGMENTS = 6;
const CIRCLE = { cx: SIZE / 2, cy: SIZE / 2, r: RADIUS, fill: 'none', strokeWidth: STROKE };

/** Strikes of one kind as a ring that closes on the way to a block, one segment each. Decorative: the text beside it says the same. */
export function StrikeRing({ count, limit, icon: Icon }: StrikeRingProps) {
  const color = count >= limit ? 'stroke-destructive' : 'stroke-warning';
  const segmented = limit > 1 && limit <= MAX_SEGMENTS;
  const step = CIRCUMFERENCE / limit;

  return (
    <span className="relative inline-flex size-10 shrink-0 items-center justify-center" aria-hidden="true">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="absolute inset-0 size-full -rotate-90">
        {segmented ? (
          Array.from({ length: limit }, (_, i) => (
            <circle
              key={i}
              {...CIRCLE}
              strokeDasharray={`${step - GAP} ${CIRCUMFERENCE - step + GAP}`}
              strokeDashoffset={-(i * step + GAP / 2)}
              className={cn('transition-[stroke] duration-300', i < count ? color : 'stroke-foreground/15')}
            />
          ))
        ) : (
          <>
            <circle {...CIRCLE} className="stroke-foreground/15" />
            {count > 0 && <circle {...CIRCLE} strokeDasharray={`${step * Math.min(count, limit)} ${CIRCUMFERENCE}`} className={color} />}
          </>
        )}
      </svg>
      <Icon className="size-4" />
    </span>
  );
}
