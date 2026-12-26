import { useId } from 'react';
import type { JudgedMessage, RuleBacktest } from '@/lib/types';
import { countOf } from '@/lib/countOf';
import { FieldNote } from './FieldNote';

const MESSAGES_SHOWN = 4;

function MessageList({ title, messages }: { title: string; messages: JudgedMessage[] }) {
  const titleId = useId();
  if (messages.length === 0) return null;
  const hidden = messages.length - MESSAGES_SHOWN;
  return (
    <div>
      <p id={titleId} className="text-sm font-medium">
        {title}
      </p>
      <ul aria-labelledby={titleId} className="mt-1 flex flex-col gap-1 text-sm">
        {messages.slice(0, MESSAGES_SHOWN).map(({ auditLogId, message, nowFlagged }) => (
          <li key={auditLogId} className="flex items-baseline gap-2">
            <span className="w-16 shrink-0 text-muted-foreground">{nowFlagged ? 'Flagged' : 'Let go'}</span>
            <span className="line-clamp-2 min-w-0 wrap-break-word">{message}</span>
          </li>
        ))}
      </ul>
      {hidden > 0 && <p className="mt-1 text-sm text-muted-foreground">and {hidden} more</p>}
    </div>
  );
}

function Failures({ failed, labelled }: { failed: number; labelled: number }) {
  if (failed === 0) return null;
  if (failed < labelled) {
    return (
      <p className="text-sm text-muted-foreground">
        Left out {failed} of the {countOf(labelled, 'message')} you rated: the classifier failed on {failed === 1 ? 'it' : 'them'}.
      </p>
    );
  }
  return <FieldNote tone="caution">There is no score: the classifier failed on {labelled === 1 ? 'the one message' : `all ${labelled} messages`} you rated.</FieldNote>;
}

/** What the marks of `RuleOutcomes` can't say: which messages the suggested rule gets wrong or would change, and what is missing from the score. */
export function RuleBacktestSummary({ backtest: { otherOutcomes, stillWrong, flips, summary } }: { backtest: RuleBacktest }) {
  const { correctBefore, correctNow, labelled, failed } = summary;
  const othersFailed = otherOutcomes.filter((outcome) => outcome === null).length;

  return (
    <div className="flex flex-col gap-3 empty:hidden">
      {correctNow < correctBefore && <FieldNote tone="caution">This rule does worse than the one you had.</FieldNote>}
      <Failures failed={failed} labelled={labelled} />
      {othersFailed > 0 && <p className="text-sm text-muted-foreground">The classifier failed on {countOf(othersFailed, 'other message')}.</p>}
      <MessageList title="Wrong with this rule" messages={stillWrong} />
      <MessageList title="Would change" messages={flips} />
    </div>
  );
}
