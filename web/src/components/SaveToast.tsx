import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, CircleAlert, Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { SaveFeedbackState } from '@/lib/saveFeedback';
import { PillButton } from './PillButton';
import { UpdateNotice, type UpdateOffer } from './UpdateNotice';

const ENTER = { duration: 0.2, ease: 'easeOut' } as const;
const EXIT = { duration: 0.15 };
const INSTANT = { duration: 0 };
const RISE_PX = 8;

interface SaveToastProps {
  state: SaveFeedbackState;
  onDismiss: () => void;
  // Waits while there is a save to report, and comes back after it.
  update?: UpdateOffer;
}

function Progress({ saved }: { saved: boolean }) {
  // Both lie in one grid cell, so the pill keeps its width as one fades into the other.
  const layer = 'col-start-1 row-start-1 flex items-center gap-2 transition-opacity duration-150';
  return (
    <div className="grid pr-4 pl-2" aria-hidden="true">
      <span className={cn(layer, saved && 'opacity-0')}>
        <span className="flex size-6 items-center justify-center">
          <Loader2 className={cn('size-4 text-foreground/70', !saved && 'animate-spin')} />
        </span>
        Saving
      </span>
      <span className={cn(layer, !saved && 'opacity-0')}>
        <span className="flex size-6 items-center justify-center rounded-full bg-active text-white">
          <Check className="size-4" strokeWidth={2.75} />
        </span>
        Saved
      </span>
    </div>
  );
}

function Failure({ failures, onDismiss }: { failures: SaveFeedbackState['failures']; onDismiss: () => void }) {
  const [first] = failures;
  const several = failures.length > 1;
  return (
    <div role="alert" className="flex min-w-0 items-center gap-2 pr-1.5 pl-2">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-red-500 text-white" aria-hidden="true">
        <CircleAlert className="size-4" strokeWidth={2.25} />
      </span>
      <div className="min-w-0 leading-5">
        <p className="wrap-break-word">{several ? `${failures.length} changes not saved` : first.message}</p>
        {!several && <p className="line-clamp-2 text-xs leading-4 font-normal wrap-break-word text-foreground/70">{first.reason}</p>}
      </div>
      <PillButton
        className="ml-1"
        onClick={() => {
          for (const { retry } of failures) void retry();
        }}
      >
        Retry
      </PillButton>
      <Button type="button" variant="ghost" size="icon-sm" className="rounded-full text-foreground/70" aria-label="Dismiss" onClick={onDismiss}>
        <X />
      </Button>
    </div>
  );
}

/** The one floating pill: it reports every automatic save, and offers an update the rest of the time. It holds a single message, so nothing piles up, and a failed save stays until it is dealt with. */
export function SaveToast({ state, onDismiss, update }: SaveToastProps) {
  const { phase, pending, failures } = state;
  const reduceMotion = useReducedMotion();
  const idleKind = update ? 'update' : null;
  const kind = failures.length > 0 ? 'failure' : phase === 'idle' ? idleKind : 'progress';

  return (
    <>
      <AnimatePresence mode="wait" initial={false}>
        {kind && (
          <motion.div
            key={kind}
            data-glass-skip=""
            initial={{ opacity: 0, y: reduceMotion ? 0 : RISE_PX }}
            animate={{ opacity: 1, y: 0, transition: reduceMotion ? INSTANT : ENTER }}
            exit={{ opacity: 0, transition: reduceMotion ? INSTANT : EXIT }}
            className="pointer-events-auto flex min-h-10 max-w-[min(28rem,100%)] items-center rounded-[1.25rem] border border-black/10 bg-white py-1.5 text-sm font-medium text-foreground shadow-[0_4px_16px_rgb(0_0_0/0.08)] dark:border-white/15 dark:bg-[#1c1c1e]"
          >
            {kind === 'failure' && <Failure failures={failures} onDismiss={onDismiss} />}
            {kind === 'progress' && <Progress saved={phase === 'saved'} />}
            {kind === 'update' && update && <UpdateNotice {...update} />}
          </motion.div>
        )}
      </AnimatePresence>
      {/* Always mounted, and emptied while a save runs, so that a repeated "Saved" is read out again. */}
      <span role="status" className="sr-only">
        {phase === 'saved' && pending === 0 ? 'Saved' : ''}
      </span>
      {/* Apart from the pill, which comes back after each save and would be read out again. */}
      <span role="status" className="sr-only">
        {update ? 'Update available' : ''}
      </span>
    </>
  );
}
