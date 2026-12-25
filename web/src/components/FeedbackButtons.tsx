import { useState, type ComponentProps } from 'react';
import { ThumbsDown, ThumbsUp, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { feedbackKinds } from '@/lib/feedback';
import { trackSave } from '@/lib/saveFeedback';
import type { AuditLogEntry, FeedbackKind } from '@/lib/types';
import { cn } from '@/lib/utils';
import { MistakePopover } from './MistakePopover';

export interface FeedbackActions {
  onGiveFeedback: (entryId: number, kind: FeedbackKind, note?: string) => Promise<void>;
  onRemoveFeedback: (entryId: number) => Promise<void>;
}

interface ThumbProps extends ComponentProps<typeof Button> {
  icon: LucideIcon;
  chosen: boolean;
}

// The touch area reaches past the button, to 44px where a finger is likely; the gap between the two keeps them from overlapping.
function Thumb({ icon: Icon, chosen, className, ...props }: ThumbProps) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      className={cn('relative rounded-full text-muted-foreground after:absolute after:-inset-x-0.5 after:-inset-y-2 pointer-coarse:after:-inset-[9px]', chosen && 'text-foreground', className)}
      {...props}
    >
      <Icon className={cn('transition-[fill]', chosen && 'fill-current')} aria-hidden="true" />
    </Button>
  );
}

/** Thumbs up and down for the classifier's verdict on one message. Shows nothing for an entry without a verdict. */
export function FeedbackButtons({ entry, onGiveFeedback, onRemoveFeedback, className }: FeedbackActions & { entry: AuditLogEntry; className?: string }) {
  // What was just pressed, shown until the server has answered.
  const [pendingRight, setPendingRight] = useState<boolean | null>(null);
  const kinds = feedbackKinds(entry);
  if (!kinds) return null;

  const given = entry.feedback?.kind;
  const right = pendingRight ?? given === kinds.right;
  const wrong = pendingRight === null && given === kinds.wrong;
  const { right: agree, wrong: disagree } = kinds;

  async function toggleRight(): Promise<void> {
    if (pendingRight !== null) return;
    setPendingRight(!right);
    await trackSave({
      key: `feedback-${entry.id}`,
      failureMessage: "Your feedback wasn't saved",
      run: () => (right ? onRemoveFeedback(entry.id) : onGiveFeedback(entry.id, agree)),
      confirm: false,
    });
    setPendingRight(null);
  }

  return (
    <div role="group" aria-label={`Feedback on the message from ${entry.contactName}`} className={cn('flex gap-1 pointer-coarse:gap-4', className)}>
      <Thumb icon={ThumbsUp} chosen={right} aria-label="Good call" title="Good call" aria-pressed={right} disabled={Boolean(entry.feedback?.undo)} onClick={toggleRight} />
      <MistakePopover
        entry={entry}
        marked={wrong}
        onSubmit={(note) => onGiveFeedback(entry.id, disagree, note)}
        onRemove={() => onRemoveFeedback(entry.id)}
        trigger={<Thumb icon={ThumbsDown} chosen={wrong} aria-label={wrong ? 'Wrong call, marked' : 'Wrong call'} title="Wrong call" />}
      />
    </div>
  );
}
