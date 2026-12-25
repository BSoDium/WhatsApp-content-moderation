import { MessageSquareWarning, PhoneMissed } from 'lucide-react';
import { formatDuration } from '@/lib/duration';
import type { StrikeLimits } from '@/lib/strikeLimits';
import { PillButton } from './PillButton';
import { SettingRow } from './SettingRow';
import { StrikeCounter } from './StrikeCounter';

interface StrikesRowProps {
  messageStrikes: number;
  callStrikes: number;
  // Not strikes yet, but resetting clears them too.
  unansweredCalls: number;
  limits: StrikeLimits;
  resetting: boolean;
  onReset: () => void;
}

/** How close a contact is to a block, for messages and for calls. */
export function StrikesRow({ messageStrikes, callStrikes, unansweredCalls, limits, resetting, onReset }: StrikesRowProps) {
  const expiry = limits.decayMs > 0 ? `One expires after ${formatDuration(limits.decayMs)} without a new one.` : 'Strikes never expire.';
  const unanswered = unansweredCalls > 0 ? ` ${unansweredCalls} unanswered ${unansweredCalls === 1 ? 'call' : 'calls'} so far.` : '';

  return (
    <>
      <SettingRow
        title="Strikes"
        description={`Messages and calls are counted separately. ${expiry}${unanswered}`}
        control={
          <div className="flex items-center gap-4">
            <StrikeCounter size="lg" icon={MessageSquareWarning} label="Message strikes" count={messageStrikes} limit={limits.messageThreshold} />
            <StrikeCounter size="lg" icon={PhoneMissed} label="Call strikes" count={callStrikes} limit={limits.callThreshold} />
          </div>
        }
      />
      {messageStrikes + callStrikes + unansweredCalls > 0 && (
        <div className="pb-4">
          <PillButton disabled={resetting} onClick={onReset}>
            Reset to zero
          </PillButton>
        </div>
      )}
    </>
  );
}
