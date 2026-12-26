import { Check, Clock, Loader2 } from 'lucide-react';
import { isUndoPending, pendingHint, undoLines } from '@/lib/feedback';
import type { FeedbackUndo } from '@/lib/types';
import { cn } from '@/lib/utils';

function StepIcon({ done, working }: { done: boolean; working: boolean }) {
  if (done) return <Check className="mt-0.5 size-4 shrink-0 text-active" strokeWidth={2.5} role="img" aria-label="Done:" />;
  const Icon = working ? Loader2 : Clock;
  return <Icon className={cn('mt-0.5 size-4 shrink-0 text-muted-foreground', working && 'animate-spin')} role="img" aria-label={working ? 'In progress:' : 'Still to do:'} />;
}

interface UndoSummaryProps {
  undo: FeedbackUndo;
  // While the server is on it, nothing is waiting on WhatsApp yet.
  working?: boolean;
}

/** What restoring a message has undone, and what is still to come. */
export function UndoSummary({ undo, working = false }: UndoSummaryProps) {
  const { keepingStrike } = undo;
  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-col gap-1.5">
        {undoLines(undo).map(({ text, done }) => (
          <li key={text} className="flex items-start gap-2">
            <StepIcon done={done} working={working} />
            <span className={done ? undefined : 'text-muted-foreground'}>{text}</span>
          </li>
        ))}
      </ul>
      {keepingStrike > 0 && (
        <p className="text-muted-foreground">
          The strike and the warning stay: they also cover {keepingStrike === 1 ? 'another removed message' : `${keepingStrike} other removed messages`}.
        </p>
      )}
      {!working && isUndoPending(undo) && <p className="text-muted-foreground">{pendingHint(undo)}</p>}
    </div>
  );
}
