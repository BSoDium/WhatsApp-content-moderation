import { Check, Clock } from 'lucide-react';
import { isUndoPending, undoLines } from '@/lib/feedback';
import type { FeedbackUndo } from '@/lib/types';

/** What restoring a message has undone, and what is still to come. */
export function UndoSummary({ undo }: { undo: FeedbackUndo }) {
  const { keepingStrike } = undo;
  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-col gap-1.5">
        {undoLines(undo).map(({ text, done }) => (
          <li key={text} className="flex items-center gap-2">
            {done ? <Check className="size-4 shrink-0 text-active" strokeWidth={2.5} aria-label="Done:" /> : <Clock className="size-4 shrink-0 text-muted-foreground" aria-label="Still to do:" />}
            <span className={done ? undefined : 'text-muted-foreground'}>{text}</span>
          </li>
        ))}
      </ul>
      {keepingStrike > 0 && (
        <p className="text-muted-foreground">
          The strike and the warning stay: they also cover {keepingStrike === 1 ? 'another removed message' : `${keepingStrike} other removed messages`}.
        </p>
      )}
      {isUndoPending(undo) && <p className="text-muted-foreground">Will finish when WhatsApp reconnects.</p>}
    </div>
  );
}
