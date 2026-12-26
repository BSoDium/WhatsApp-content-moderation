import type { RuleTestProgress } from '@/lib/types';
import { countOf } from '@/lib/countOf';
import { describeTimeLeft } from '@/lib/timeLeft';

interface RuleTestStatusProps {
  // How many messages the rule is tested on.
  total: number;
  // Null while the rule is being written.
  test: RuleTestProgress | null;
}

function pace(checked: number, total: number, msPerMessage: number | null): string {
  const position = `Message ${Math.min(checked + 1, total)} of ${total}`;
  return msPerMessage === null ? position : `${position}, ${describeTimeLeft((total - checked) * msPerMessage)}`;
}

/** Always two lines, whatever it says, so that a new message never moves what is around it. */
export function RuleTestStatus({ total, test }: RuleTestStatusProps) {
  const checked = test ? test.backtest.ratedOutcomes.length + test.backtest.otherOutcomes.length : 0;

  return (
    <div className="text-sm leading-5 text-muted-foreground">
      {test && <div role="progressbar" aria-label="Messages tested" aria-valuemin={0} aria-valuenow={checked} aria-valuemax={total} aria-valuetext={`${checked} of ${total}`} className="sr-only" />}
      <p className="h-5 truncate">{test ? test.judging !== null && <>Judging “{test.judging}”</> : total > 0 && `Next, it is tested on ${countOf(total, 'message')}.`}</p>
      <p className="h-5 truncate tabular-nums">{test ? pace(checked, total, test.msPerMessage) : 'You can leave this page.'}</p>
    </div>
  );
}
