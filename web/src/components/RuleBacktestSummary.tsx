import type { JudgedMessage, RuleBacktest } from '@/lib/types';
import { cn } from '@/lib/utils';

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
  if (messages.length === 0) return null;
  const hidden = messages.length - MESSAGES_SHOWN;
  return (
    <div>
      <p className="text-sm font-medium">{title}</p>
      <ul className="mt-1 flex flex-col gap-1 text-sm">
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

/** What the suggested rule gets right and what it would change, on messages that really arrived. */
export function RuleBacktestSummary({ backtest }: { backtest: RuleBacktest }) {
  const { stillWrong, flips, summary } = backtest;
  const judged = summary.labelled - summary.failed;
  const { correctBefore, correctNow } = summary;
  const tone = correctNow < correctBefore ? 'text-red-700 dark:text-destructive' : correctNow > correctBefore ? 'text-green-700 dark:text-green-500' : undefined;

  return (
    <div className="flex flex-col gap-3">
      {judged > 0 && (
        <div>
          <p className="text-sm font-medium">Right on the messages you rated</p>
          <dl className="mt-1 flex gap-10">
            <Score label="Saved rule" correct={correctBefore} total={judged} />
            <Score label="This rule" correct={correctNow} total={judged} tone={tone} />
          </dl>
        </div>
      )}
      {summary.failed > 0 && (
        <p className="text-sm text-muted-foreground">
          The classifier failed on {summary.failed} of the {summary.labelled} messages you rated.
        </p>
      )}
      <MessageList title="Still wrong with this rule" messages={stillWrong} />
      <MessageList title="Other recent messages it would judge differently" messages={flips} />
      {flips.length === 0 && summary.checkedUnlabelled > 0 && <p className="text-sm text-muted-foreground">No change on {summary.checkedUnlabelled} other recent messages.</p>}
    </div>
  );
}
