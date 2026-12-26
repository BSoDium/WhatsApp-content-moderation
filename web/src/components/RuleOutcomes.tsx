import type { ReactNode } from 'react';
import type { RuleBacktest } from '@/lib/types';
import { cn } from '@/lib/utils';
import { countOf } from '@/lib/countOf';
import { OutcomeMark, type Outcome } from './OutcomeMark';

// More marks than this leave each one only a few pixels on a phone.
const MAX_ROOMY = 28;

interface RuleOutcomesProps {
  // How many rated and other messages the rule is tested on.
  rated: number;
  others: number;
  // Null before the test starts; partial while it runs.
  backtest: RuleBacktest | null;
  // Whether a message is being judged now.
  judging?: boolean;
  // Names the rule the suggestion is compared with.
  comparedWith?: string;
}

function outcomesOf<T>(size: number, results: (T | null)[], judging: boolean, read: (result: T) => Outcome): Outcome[] {
  return Array.from({ length: size }, (_, index) => {
    if (index >= results.length) return judging && index === results.length ? 'judging' : 'pending';
    const result = results[index];
    return result === null ? 'failed' : read(result);
  });
}

function Row({ label, outcomes, started, tone, children }: { label: string; outcomes: Outcome[]; started: boolean; tone?: string; children: ReactNode }) {
  const dense = outcomes.length > MAX_ROOMY;
  return (
    <div className="contents">
      <span className="text-muted-foreground">{label}</span>
      <span className={cn('flex min-w-0', dense ? 'gap-px' : 'gap-[3px]')} aria-hidden="true">
        {outcomes.map((outcome, index) => (
          <OutcomeMark key={index} outcome={outcome} dense={dense} />
        ))}
      </span>
      <span className={cn('font-medium whitespace-nowrap tabular-nums', !started && 'invisible', tone)}>{children}</span>
    </div>
  );
}

function verdictTone({ correctBefore, correctNow }: RuleBacktest['summary']): string | undefined {
  if (correctNow === correctBefore) return undefined;
  return correctNow > correctBefore ? 'text-green-700 dark:text-green-500' : 'text-red-700 dark:text-destructive';
}

/**
 * Both rules on every tested message, one mark each. A message keeps its
 * column, so a hollow mark above a full one is a mistake the suggestion fixes.
 * The same marks wait, fill in and stay as the result.
 */
export function RuleOutcomes({ rated, others, backtest, judging = false, comparedWith = 'Saved rule' }: RuleOutcomesProps) {
  const ratedOutcomes = backtest?.ratedOutcomes ?? [];
  const otherOutcomes = backtest?.otherOutcomes ?? [];
  const started = backtest !== null;
  const judgingRated = judging && ratedOutcomes.length < rated;
  const finished = started && ratedOutcomes.length + otherOutcomes.length === rated + others;

  return (
    <div className="grid grid-cols-[max-content_minmax(0,max-content)_max-content] items-center gap-x-3 gap-y-1 text-sm leading-5">
      {rated > 0 && (
        <>
          <p className="col-span-3 font-medium">{rated === 1 ? 'On the message you rated' : `On the ${rated} messages you rated`}</p>
          <Row started={started} label={comparedWith} outcomes={outcomesOf(rated, ratedOutcomes, judgingRated, ({ before }) => (before ? 'right' : 'wrong'))}>
            {backtest?.summary.correctBefore ?? 0} right
          </Row>
          <Row started={started} label="This rule" outcomes={outcomesOf(rated, ratedOutcomes, judgingRated, ({ now }) => (now ? 'right' : 'wrong'))} tone={finished ? verdictTone(backtest.summary) : undefined}>
            {backtest?.summary.correctNow ?? 0} right
          </Row>
        </>
      )}
      {others > 0 && (
        <>
          <p className="col-span-3 mt-2 font-medium">On {countOf(others, 'other recent message')}</p>
          <Row started={started} label="Would change" outcomes={outcomesOf(others, otherOutcomes, judging && !judgingRated, (changed) => (changed ? 'changed' : 'same'))}>
            {otherOutcomes.filter(Boolean).length}
          </Row>
        </>
      )}
    </div>
  );
}
