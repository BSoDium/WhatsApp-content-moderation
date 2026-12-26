import { cn } from '@/lib/utils';

export type Outcome = 'pending' | 'judging' | 'right' | 'wrong' | 'same' | 'changed' | 'failed';

// Shape as well as tone tells them apart: full, hollow, a dot for "nothing to see", a dash for "no answer".
const LOOKS: Record<Outcome, string> = {
  pending: 'h-full max-w-2 bg-foreground/12',
  judging: 'h-full max-w-2 animate-pulse bg-foreground/35',
  right: 'h-full max-w-2 bg-foreground/85',
  wrong: 'h-full max-w-2 border-[1.5px] border-foreground/50',
  same: 'h-1 max-w-1 bg-foreground/45',
  changed: 'h-full max-w-2 bg-foreground/85',
  failed: 'h-0.5 max-w-2 bg-foreground/45',
};

// A mark this thin has no inside left to show as hollow.
const DENSE_WRONG = 'h-1.5 max-w-2 bg-foreground/45';

/** What became of one tested message. Marks share out the width they are given, however many there are. */
export function OutcomeMark({ outcome, dense = false }: { outcome: Outcome; dense?: boolean }) {
  return (
    <span className="flex h-3.5 w-2 min-w-0 items-center justify-center">
      <span className={cn('w-full rounded-full transition-[height,max-width,background-color,border-color] duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)]', dense && outcome === 'wrong' ? DENSE_WRONG : LOOKS[outcome])} />
    </span>
  );
}
