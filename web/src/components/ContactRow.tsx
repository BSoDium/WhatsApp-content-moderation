import { memo } from 'react';
import { Ban, History, MessageSquareWarning, PhoneMissed } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { compactRelativeTime, moderationState, timeUntil } from '@/lib/contact';
import { BlockButton } from './BlockButton';
import { ContactAvatar } from './ContactAvatar';
import { StrikeCounter } from './StrikeCounter';
import { ModerationSwitch } from './ModerationSwitch';
import { ROW_ACTION, UnblockButton } from './UnblockButton';
import type { StrikeLimits } from '@/lib/strikeLimits';
import type { Contact, RosterEntry } from '@/lib/types';

interface ContactRowProps {
  contact: Contact;
  monitored: boolean;
  entry: RosterEntry | undefined;
  strikeLimits: StrikeLimits;
  selected: boolean;
  // Position within its section, which is drawn as one rounded group.
  first: boolean;
  last: boolean;
  onSelect: (contactId: string) => void;
  onToggle: (contactId: string, monitored: boolean) => Promise<void>;
  onViewHistory: (contactId: string) => void;
  onBlock: (contactId: string, unblockAt: number | null) => Promise<void>;
  onUnblock: (contactId: string) => Promise<void>;
}

const ROW_LAYOUT = 'relative flex items-center gap-3 bg-group px-4 py-2.5';
// Touch has no hover to reveal these with; there they are one tap away, on the contact's own page.
const REVEALED_ON_HOVER = 'opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100 [@media(hover:none)]:hidden';
const SKELETON_ROW_COUNT = 8;
// Inset to where the text starts: the row's padding, the avatar and the gap after it.
const SEPARATOR = 'before:absolute before:top-0 before:right-0 before:left-17 before:h-px before:bg-border';
const SELF_NAME_COLOR = 'text-emerald-600 dark:text-emerald-400';

function groupEdges(first: boolean, last: boolean): string {
  return cn(first ? 'rounded-t-2xl' : SEPARATOR, last && 'rounded-b-2xl');
}

// Memoized so a keystroke in the search box, which re-renders ContactList, doesn't re-render every row.
export const ContactRow = memo(function ContactRow({ contact, monitored, entry, strikeLimits, selected, first, last, onSelect, onToggle, onViewHistory, onBlock, onUnblock }: ContactRowProps) {
  // Only blocks turning it ON: an already-monitored self (TEST_ALLOW_SELF turned back off) must stay switch-off-able.
  const selfBlocked = contact.isSelf && !contact.allowSelf && !monitored;
  const { strikeCount, block } = moderationState(contact, entry);
  const callStrikeCount = entry?.callNuisance.strikeCount ?? 0;
  const strikes = (strikeCount > 0 || callStrikeCount > 0) && (
    <>
      {strikeCount > 0 && <StrikeCounter icon={MessageSquareWarning} label="Message strikes" count={strikeCount} limit={strikeLimits.messageThreshold} />}
      {callStrikeCount > 0 && <StrikeCounter icon={PhoneMissed} label="Call strikes" count={callStrikeCount} limit={strikeLimits.callThreshold} />}
    </>
  );

  return (
    <li
      data-reorder-key={contact.id}
      data-reorder-fill=""
      className={cn(
        ROW_LAYOUT,
        groupEdges(first, last),
        'group/row cursor-pointer has-[[data-row-title]:focus-visible]:z-10 has-[[data-row-title]:focus-visible]:ring-3 has-[[data-row-title]:focus-visible]:ring-ring/50 has-[[data-row-title]:focus-visible]:ring-inset',
        selected ? 'bg-group-selected' : 'hover:bg-group-hover',
      )}
      onClick={() => onSelect(contact.id)}
    >
      <ContactAvatar contact={contact} size="lg" />
      <div className="min-w-0 flex-1">
        {/* No handler of its own: its click, from the keyboard too, bubbles to the row's. */}
        <button type="button" data-row-title="" aria-current={selected || undefined} className="flex max-w-full min-w-0 cursor-pointer items-baseline gap-1.5 text-left font-medium outline-none">
          <span className={cn('truncate', contact.isSelf && SELF_NAME_COLOR)}>{contact.name}</span>
          {contact.isSelf && <span className="shrink-0 font-normal text-muted-foreground">(You)</span>}
        </button>
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          {block ? (
            <span className="flex min-w-0 items-center gap-1.5">
              <Ban className="size-3.5 shrink-0 text-warning" strokeWidth={2.5} aria-hidden="true" />
              <span className="truncate">
                {block.unblockAt === null ? (
                  'Blocked'
                ) : (
                  <>
                    {/* The icon says it where the row is too narrow for both. */}
                    <span className="@max-lg:sr-only">Blocked, </span>
                    {timeUntil(block.unblockAt)} left
                  </>
                )}
              </span>
            </span>
          ) : (
            <span className="truncate first-letter:uppercase">{compactRelativeTime(contact.lastMessageAt)}</span>
          )}
          {strikes && <span className="flex shrink-0 items-center gap-3 @lg:hidden">{strikes}</span>}
        </div>
      </div>
      <Button
        variant="secondary"
        size="sm"
        aria-label={`View message history for ${contact.name}`}
        title="Message history"
        onClick={(event) => {
          event.stopPropagation();
          onViewHistory(contact.id);
        }}
        className={cn(ROW_ACTION, REVEALED_ON_HOVER)}
      >
        <History data-icon="inline-start" className="text-muted-foreground" />
        {/* A narrow row can't hold this label as well as a second button or the strikes next to the time. */}
        <span className={cn((block || strikes) && '@max-lg:hidden')}>History</span>
      </Button>
      {!block && !contact.isSelf && <BlockButton contactName={contact.name} onBlock={(unblockAt) => onBlock(contact.id, unblockAt)} className={REVEALED_ON_HOVER} />}
      {strikes && <div className="hidden shrink-0 items-center gap-4 @lg:flex">{strikes}</div>}
      {block && <UnblockButton blockedUntil={block.unblockAt} contactName={contact.name} onUnblock={() => onUnblock(contact.id)} />}
      <ModerationSwitch
        label={selfBlocked ? "You can't moderate your own account" : `Moderate ${contact.name}`}
        checked={monitored}
        disabled={selfBlocked}
        onCheckedChange={(next) => onToggle(contact.id, next)}
      />
    </li>
  );
});

function ContactRowSkeleton({ first, last }: { first: boolean; last: boolean }) {
  return (
    <li className={cn(ROW_LAYOUT, groupEdges(first, last))} aria-hidden="true">
      <Skeleton className="size-10 shrink-0 rounded-full bg-foreground/10" />
      <div className="min-w-0 flex-1 space-y-2 py-1">
        <Skeleton className="h-4 w-32 bg-foreground/10" />
        <Skeleton className="h-3 w-24 bg-foreground/10" />
      </div>
      <Skeleton className="h-[22px] w-[50px] shrink-0 rounded-full bg-foreground/10" />
    </li>
  );
}

export function ContactRowSkeletons() {
  return Array.from({ length: SKELETON_ROW_COUNT }, (_, i) => <ContactRowSkeleton key={i} first={i === 0} last={i === SKELETON_ROW_COUNT - 1} />);
}
