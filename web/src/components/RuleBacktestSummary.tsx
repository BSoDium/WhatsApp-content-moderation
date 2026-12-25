import { useId } from 'react';
import type { JudgedMessage, RuleBacktest } from '@/lib/types';
import { cn } from '@/lib/utils';
import { FieldNote } from './FieldNote';

const MESSAGES_SHOWN = 4;

function Score({ label, correct, total, tone }: { label: string; correct: number; total: number; tone?: string }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className={cn('text-xl font-semibold tabular-nums', tone)}>
        {correct} <span className="text-sm font-normal text-muted-foreground">of {total}</span>
      </dd>
    </div>
  );
}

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

function countOf(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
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

interface RuleBacktestSummaryProps {
  backtest: RuleBacktest;
  // Names the rule the suggestion was scored against.
  comparedWith?: string;
}

/** What the suggested rule gets right and what it would change, on messages that really arrived. */
export function RuleBacktestSummary({ backtest, comparedWith = 'Saved rule' }: RuleBacktestSummaryProps) {
  const { stillWrong, flips, summary } = backtest;
  const { correctBefore, correctNow, labelled, failed, checkedUnlabelled } = summary;
  const judged = labelled - failed;
  const worse = correctNow < correctBefore;
  const tone = worse ? 'text-red-700 dark:text-destructive' : correctNow > correctBefore ? 'text-green-700 dark:text-green-500' : undefined;

  return (
    <div className="flex flex-col gap-3">
      {judged > 0 && (
        <div>
          <p className="text-sm font-medium">Right on the messages you rated</p>
          <dl className="mt-1 flex gap-10">
            <Score label={comparedWith} correct={correctBefore} total={judged} />
            <Score label="This rule" correct={correctNow} total={judged} tone={tone} />
          </dl>
        </div>
      )}
      {worse && <FieldNote tone="caution">This rule does worse than the one you had.</FieldNote>}
      <Failures failed={failed} labelled={labelled} />
      <MessageList title="Wrong with this rule" messages={stillWrong} />
      <MessageList title={`Would change on ${flips.length} of ${countOf(checkedUnlabelled, 'other recent message')}`} messages={flips} />
      {flips.length === 0 && checkedUnlabelled > 0 && <p className="text-sm text-muted-foreground">No change on {countOf(checkedUnlabelled, 'other recent message')}.</p>}
    </div>
  );
}
