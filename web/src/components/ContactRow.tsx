import { memo } from 'react';
import { Ban, MessageSquareWarning, PhoneMissed } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { compactRelativeTime, moderationState, timeUntil } from '@/lib/contact';
import { BlockButton } from './BlockButton';
import { ContactAvatar } from './ContactAvatar';
import { StrikeCounter } from './StrikeCounter';
import { ModerationSwitch } from './ModerationSwitch';
import { RowAction } from './RowAction';
import { UnblockButton } from './UnblockButton';
import type { StrikeLimits } from '@/lib/strikeLimits';
import type { Contact, RosterEntry } from '@/lib/types';

interface ContactRowProps {
  contact: Contact;
  monitored: boolean;
  entry: RosterEntry | undefined;
  strikeLimits: StrikeLimits;
  selected: boolean;
  // Position within its section, which is drawn as one rounded group.
  index: number;
  count: number;
  onSelect: (contactId: string) => void;
  onToggle: (contactId: string, monitored: boolean) => Promise<void>;
  // Whether a finger or the mouse button is down on the switch.
  onSwitchHeld?: (held: boolean) => void;
  onViewHistory: (contactId: string) => void;
  onBlock: (contactId: string, unblockAt: number | null) => Promise<void>;
  onUnblock: (contactId: string) => Promise<void>;
}

// The contact list works out where rows are from this, so a row's classes must add up to it.
export const ROW_HEIGHT_REM = 4;
const ROW_LAYOUT = 'relative flex h-16 items-center gap-3 bg-(--row-fill) px-4 py-2.5 [--row-fill:var(--group)]';
// Laid over the end of the text, on the row's own colour, so that hidden actions leave the name its full width and shown ones move nothing.
const ACTIONS_OVERLAY =
  'absolute inset-y-0 right-0 flex items-center gap-2 bg-(--row-fill) pl-1 before:absolute before:inset-y-0 before:right-full before:w-3 before:bg-linear-to-l before:from-(--row-fill) before:to-transparent';
// Touch has no hover to reveal them with; there they are one tap away, on the contact's own page.
const REVEALED_ON_HOVER =
  'opacity-0 transition-opacity duration-150 group-hover/row:opacity-100 group-has-[:focus-visible]/row:opacity-100 group-has-aria-expanded/row:opacity-100 [@media(hover:none)]:hidden';
const SKELETON_ROW_COUNT = 8;
// Inset to where the text starts: the row's padding, the avatar and the gap after it.
const SEPARATOR = 'before:absolute before:top-0 before:right-0 before:left-17 before:h-px before:bg-border';
const SELF_NAME_COLOR = 'text-emerald-700 dark:text-emerald-400';

function groupEdges(first: boolean, last: boolean): string {
  return cn(first ? 'rounded-t-2xl' : SEPARATOR, last && 'rounded-b-2xl');
}

// Memoized so a keystroke in the search box, which re-renders ContactList, doesn't re-render every row.
export const ContactRow = memo(function ContactRow({ contact, monitored, entry, strikeLimits, selected, index, count, onSelect, onToggle, onSwitchHeld, onViewHistory, onBlock, onUnblock }: ContactRowProps) {
  // Only blocks turning it ON: an already-monitored self (TEST_ALLOW_SELF turned back off) must stay switch-off-able.
  const selfBlocked = contact.isSelf && !contact.allowSelf && !monitored;
  const { strikeCount, block } = moderationState(contact, entry);
  const callStrikeCount = entry?.callNuisance.strikeCount ?? 0;
  const hasStrikes = strikeCount > 0 || callStrikeCount > 0;

  return (
    <li
      data-reorder-key={contact.id}
      data-reorder-fill=""
      // Most of the list isn't in the page, so the browser can't count it.
      aria-setsize={count}
      aria-posinset={index + 1}
      className={cn(
        ROW_LAYOUT,
        groupEdges(index === 0, index === count - 1),
        'group/row cursor-pointer has-data-glass-switch:z-10 has-[[data-row-title]:focus-visible]:z-10 has-[[data-row-title]:focus-visible]:ring-3 has-[[data-row-title]:focus-visible]:ring-ring/50 has-[[data-row-title]:focus-visible]:ring-inset',
        selected ? '[--row-fill:var(--group-selected)]' : 'hover:[--row-fill:var(--group-hover)] has-aria-expanded:[--row-fill:var(--group-hover)]',
      )}
      onClick={() => onSelect(contact.id)}
    >
      <ContactAvatar contact={contact} size="lg" />
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <div className="relative min-w-0 flex-1">
          {/* No handler of its own: its click, from the keyboard too, bubbles to the row's. */}
          <button type="button" data-row-title="" aria-current={selected || undefined} className="flex max-w-full min-w-0 cursor-pointer items-baseline gap-1.5 text-left font-medium outline-none">
            <span className={cn('truncate', contact.isSelf && SELF_NAME_COLOR)}>{contact.name}</span>
            {contact.isSelf && <span className="shrink-0 font-normal text-group-muted-foreground">(You)</span>}
          </button>
          {/* One line tall: what doesn't fit wraps out of sight instead of being cut in half. */}
          <div className="flex h-5 flex-wrap items-center gap-x-3 overflow-hidden text-sm text-group-muted-foreground">
            {block ? (
              <span className="flex h-5 min-w-0 items-center gap-1.5">
                <Ban className="size-3.5 shrink-0 text-warning" strokeWidth={2.5} aria-hidden="true" />
                <span className="truncate">
                  {block.unblockAt === null ? (
                    'Blocked'
                  ) : (
                    <>
                      {/* The icon says it where the row is too narrow for both, or for the strikes as well. */}
                      <span className={cn('@max-[23rem]:sr-only', hasStrikes && '@max-lg:sr-only')}>Blocked, </span>
                      {timeUntil(block.unblockAt)} left
                    </>
                  )}
                </span>
              </span>
            ) : (
              <span className="h-5 truncate first-letter:uppercase">{compactRelativeTime(contact.lastMessageAt)}</span>
            )}
            {strikeCount > 0 && <StrikeCounter icon={MessageSquareWarning} label="Message strikes" count={strikeCount} limit={strikeLimits.messageThreshold} />}
            {callStrikeCount > 0 && <StrikeCounter icon={PhoneMissed} label="Call strikes" count={callStrikeCount} limit={strikeLimits.callThreshold} />}
          </div>
          <div className={cn(ACTIONS_OVERLAY, REVEALED_ON_HOVER)}>
            <RowAction className="@max-lg:w-16" aria-label={`View message history for ${contact.name}`} onClick={() => onViewHistory(contact.id)}>
              History
            </RowAction>
            {!block && !contact.isSelf && <BlockButton contactName={contact.name} onBlock={(unblockAt) => onBlock(contact.id, unblockAt)} />}
          </div>
        </div>
        {block && <UnblockButton blockedUntil={block.unblockAt} contactName={contact.name} onUnblock={() => onUnblock(contact.id)} />}
      </div>
      <ModerationSwitch
        label={selfBlocked ? "You can't moderate your own account" : `Moderate ${contact.name}`}
        checked={monitored}
        disabled={selfBlocked}
        onCheckedChange={(next) => onToggle(contact.id, next)}
        onHeldChange={onSwitchHeld}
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
