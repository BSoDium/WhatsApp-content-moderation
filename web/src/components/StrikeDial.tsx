import { cn } from '@/lib/utils';

interface StrikeDialProps {
  count: number;
  limit: number;
}

const VIEW_BOX = 24;
const CENTER = VIEW_BOX / 2;
// Lucide's Ban sign as the list draws it, so that the circle that fills up is the one that ends up crossed out.
const RIM = { radius: 10, stroke: 2.5 };
const FACE_RADIUS = 6;

/** Strikes as a dial that fills up on the way to a block. Decorative: the text beside it says the same. */
export function StrikeDial({ count, limit }: StrikeDialProps) {
  const circumference = Math.PI * FACE_RADIUS;
  const share = Math.min(count / limit, 1);
  return (
    <svg viewBox={`0 0 ${VIEW_BOX} ${VIEW_BOX}`} className={cn('size-3.5 shrink-0 -rotate-90', count >= limit ? 'text-destructive' : 'text-warning')} fill="none" stroke="currentColor" aria-hidden="true">
      <circle cx={CENTER} cy={CENTER} r={RIM.radius} strokeWidth={RIM.stroke} />
      {/* A stroke as wide as the face draws a wedge without any path maths. */}
      <circle cx={CENTER} cy={CENTER} r={FACE_RADIUS / 2} strokeWidth={FACE_RADIUS} strokeDasharray={`${circumference * share} ${circumference}`} />
    </svg>
  );
}
