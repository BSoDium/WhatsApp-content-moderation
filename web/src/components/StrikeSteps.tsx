import { Ban } from 'lucide-react';
import { formatDuration } from '@/lib/duration';
import { StrikeDial } from './StrikeDial';

interface StrikeStepsProps {
  limit: number;
  blockMs: number;
  // Whether later blocks last longer than this one.
  blocksGrow: boolean;
}

// Past this many, only the first and the last before the block are drawn.
const MAX_STEPS = 4;

function stepsBefore(limit: number): number[] {
  if (limit <= MAX_STEPS) return Array.from({ length: limit - 1 }, (_, i) => i + 1);
  return [1, limit - 1];
}

/** What each strike leads to under the current settings, drawn with the marks the contact list uses. */
export function StrikeSteps({ limit, blockMs, blocksGrow }: StrikeStepsProps) {
  if (!Number.isInteger(limit) || limit < 1) return null;
  const steps = stepsBefore(limit);
  return (
    <ol aria-label="What each strike leads to" className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-foreground/70 tabular-nums">
      {steps.map((step, i) => (
        <li key={step} className="flex items-center gap-1.5">
          {i > 0 && step - steps[i - 1] > 1 && <span className="mr-2.5">to</span>}
          <StrikeDial count={step} limit={limit} />
          Strike {step}
        </li>
      ))}
      <li className="flex items-center gap-1.5">
        <Ban className="size-3.5 shrink-0 text-warning" strokeWidth={2.5} aria-hidden="true" />
        Strike {limit}: blocked for about {formatDuration(blockMs)}
        {blocksGrow && ' at first'}
      </li>
    </ol>
  );
}
