import { MessageSquare, Phone, type LucideIcon } from 'lucide-react';
import type { StrikeLimits } from '@/lib/strikeLimits';
import { strikeExpiry, strikeOutlook, strikeText, type StrikeCount, type StrikeEffect } from '@/lib/strikes';
import { PillButton } from './PillButton';
import { SettingRow } from './SettingRow';
import { StrikeRing } from './StrikeRing';

interface StrikesRowProps {
  messageStrikes: number;
  callStrikes: number;
  // Not strikes yet, but resetting clears them too.
  unansweredCalls: number;
  limits: StrikeLimits;
  effect: StrikeEffect;
  resetting: boolean;
  onReset: () => void;
}

interface StrikeGaugeProps {
  icon: LucideIcon;
  title: string;
  strikes: StrikeCount;
  limited: boolean;
}

function StrikeGauge({ icon, title, strikes: { count, limit }, limited }: StrikeGaugeProps) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      {/* Nothing to close in on without a limit. */}
      <StrikeRing icon={icon} count={limited ? count : 0} limit={limit} />
      <div className="min-w-0 text-sm">
        <dt className="font-medium">{title}</dt>
        <dd className="text-foreground/70 tabular-nums">{strikeText(count, limit, { limited })}</dd>
      </div>
    </div>
  );
}

/** How close a contact is to a block, for messages and for calls. */
export function StrikesRow({ messageStrikes, callStrikes, unansweredCalls, limits, effect, resetting, onReset }: StrikesRowProps) {
  const messages: StrikeCount = { kind: 'message', count: messageStrikes, limit: limits.messageThreshold };
  const calls: StrikeCount = { kind: 'call', count: callStrikes, limit: limits.callThreshold };
  const unanswered = unansweredCalls > 0 ? ` ${unansweredCalls}\u00a0unanswered ${unansweredCalls === 1 ? 'call' : 'calls'} so far.` : '';
  const limited = effect !== 'none';

  return (
    <SettingRow
      title="Strikes"
      control={
        messageStrikes + callStrikes + unansweredCalls > 0 && (
          <PillButton aria-label="Reset strikes to zero" disabled={resetting} onClick={onReset}>
            Reset
          </PillButton>
        )
      }
    >
      <dl className="mt-2.5 grid grid-cols-2 gap-4">
        <StrikeGauge icon={MessageSquare} title="Messages" strikes={messages} limited={limited} />
        <StrikeGauge icon={Phone} title="Calls" strikes={calls} limited={limited} />
      </dl>
      <p className="mt-3 text-sm text-foreground/70">
        {strikeOutlook(messages, calls, effect)} {strikeExpiry(limits.decayMs)}
        {unanswered}
      </p>
    </SettingRow>
  );
}
