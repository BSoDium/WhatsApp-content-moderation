import { useEffect, useMemo, useRef, useState, type UIEvent } from 'react';
import { Command } from 'cmdk';
import { Check, ChevronDown, UsersRound } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { matchesQuery, matchingNumber, namesakeFinder, numberLabel } from '@/lib/contact';
import { FLOATING_SURFACE } from '@/lib/floatingCard';
import type { Contact } from '@/lib/types';
import { cn } from '@/lib/utils';
import { ContactAvatar } from './ContactAvatar';
import { SearchField } from './SearchField';

interface ContactFilterProps {
  contacts: Contact[];
  // Empty for everyone.
  value: string;
  onValueChange: (contactId: string) => void;
}

const EVERYONE = 'All contacts';
const EVERYONE_KEY = 'all';
const TOUCH_QUERY = '(pointer: coarse)';
// Drawing thousands of rows at once would hold up the opening, so more are added as the end comes near.
const ROWS_PER_STEP = 40;
const LOAD_AHEAD_PX = 400;
const ROW = 'flex h-11 cursor-pointer items-center gap-2.5 rounded-lg px-2 select-none data-[selected=true]:bg-foreground/8';

/** Narrows the messages to one contact, found by name or number. */
export function ContactFilter({ contacts, value, onValueChange }: ContactFilterProps) {
  const [open, setOpen] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const chosenName = value === '' ? EVERYONE : (contacts.find((contact) => contact.id === value)?.name ?? value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={`Filter by contact: ${chosenName}`}
        className="flex h-8 w-full min-w-0 cursor-pointer items-center justify-between gap-1.5 rounded-lg border border-input bg-transparent pr-2 pl-2.5 text-sm transition-colors outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 sm:w-44 dark:bg-input/30 dark:hover:bg-input/50"
      >
        <span className="truncate">{chosenName}</span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </PopoverTrigger>
      {/* One height for every search, or it would shrink and switch sides of its button while in use. */}
      <PopoverContent
        ref={contentRef}
        align="start"
        collisionPadding={16}
        aria-label="Filter by contact"
        className={cn('h-96 max-h-(--radix-popover-content-available-height) w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl p-0', FLOATING_SURFACE)}
        // On a touch screen, focus on the search field would bring up the keyboard over the list.
        onOpenAutoFocus={(event) => {
          if (!window.matchMedia(TOUCH_QUERY).matches) return;
          event.preventDefault();
          contentRef.current?.focus();
        }}
      >
        <ContactChoices
          contacts={contacts}
          value={value}
          onChoose={(contactId) => {
            setOpen(false);
            if (contactId !== value) onValueChange(contactId);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

// Mounted with the popover, so it always opens on an empty search.
function ContactChoices({ contacts, value, onChoose }: { contacts: Contact[]; value: string; onChoose: (contactId: string) => void }) {
  const [search, setSearch] = useState('');
  const [rowLimit, setRowLimit] = useState(ROWS_PER_STEP);
  const listRef = useRef<HTMLDivElement>(null);
  const hasNamesake = useMemo(() => namesakeFinder(contacts), [contacts]);
  const query = search.trim().toLowerCase();
  const matches = query === '' ? chosenFirst(contacts, value) : contacts.filter((contact) => matchesQuery(contact, query));

  function searchFor(next: string): void {
    setSearch(next);
    setRowLimit(ROWS_PER_STEP);
  }

  // Once the new results are drawn, cmdk still scrolls to the row that was highlighted before them, so this waits for it.
  useEffect(() => {
    const frame = requestAnimationFrame(() => listRef.current?.scrollTo({ top: 0 }));
    return () => cancelAnimationFrame(frame);
  }, [query]);

  function drawAhead({ currentTarget: list }: UIEvent<HTMLElement>): void {
    if (rowLimit < matches.length && list.scrollHeight - list.scrollTop - list.clientHeight < LOAD_AHEAD_PX) setRowLimit(rowLimit + ROWS_PER_STEP);
  }

  return (
    <Command label="Search by name or number" shouldFilter={false} defaultValue={value || EVERYONE_KEY} className="flex min-h-0 flex-1 flex-col outline-none">
      <div className="p-3 pb-2">
        {/* `asChild` hands the field what ties it to the highlighted row for a screen reader. */}
        <Command.Input asChild value={search} onValueChange={searchFor}>
          <SearchField label="Search by name or number" value={search} onValueChange={searchFor} />
        </Command.Input>
      </div>
      {query !== '' && matches.length === 0 && (
        <p role="status" className="flex flex-1 items-center justify-center px-4 pb-12 text-center text-muted-foreground">
          No contact matches.
        </p>
      )}
      <Command.List label="Contacts" ref={listRef} onScroll={drawAhead} className={cn('min-h-0 flex-1 scroll-py-2 overflow-y-auto overscroll-contain px-2 [overflow-anchor:none] pb-2', query !== '' && matches.length === 0 && 'hidden')}>
        {query === '' && (
          <Command.Item value={EVERYONE_KEY} className={ROW} onSelect={() => onChoose('')}>
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-foreground/10" aria-hidden="true">
              <UsersRound className="size-3.5" />
            </span>
            <span className="min-w-0 flex-1 truncate font-medium">{EVERYONE}</span>
            {value === '' && <ChosenMark />}
          </Command.Item>
        )}
        {matches.slice(0, rowLimit).map((contact) => {
          const number = numberFound(contact, query) ?? (hasNamesake(contact) ? contact.id : undefined);
          return (
            <Command.Item key={contact.id} value={contact.id} className={ROW} onSelect={() => onChoose(contact.id)}>
              <ContactAvatar contact={contact} size="sm" />
              <span className="min-w-0 flex-1 truncate font-medium">{contact.name}</span>
              {number && <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{numberLabel(number)}</span>}
              {contact.id === value && <ChosenMark />}
            </Command.Item>
          );
        })}
      </Command.List>
    </Command>
  );
}

function ChosenMark() {
  return <Check className="size-4 shrink-0" aria-label="Chosen" />;
}

function chosenFirst(contacts: Contact[], chosenId: string): Contact[] {
  const chosen = contacts.find((contact) => contact.id === chosenId);
  return chosen ? [chosen, ...contacts.filter((contact) => contact !== chosen)] : contacts;
}

/** The number a contact was found by, when their name doesn't match the search. */
function numberFound(contact: Contact, query: string): string | undefined {
  return contact.name.toLowerCase().includes(query) ? undefined : matchingNumber(contact, query);
}
