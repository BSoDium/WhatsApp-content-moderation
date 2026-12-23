import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { matchesQuery } from '@/lib/contact';
import { clamp01, useScrollLinkedStyle } from '@/lib/useScrollLinkedStyle';
import { fadeAndSlide } from '@/lib/listReorderAnimation';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { ContactRow, ContactRowSkeleton } from './ContactRow';
import type { StrikeLimits } from '@/lib/strikeLimits';
import type { Contact, RosterEntry } from '@/lib/types';

interface ContactListProps {
  contacts: Contact[];
  roster: RosterEntry[];
  strikeLimits: StrikeLimits;
  selectedId: string | null;
  onSelect: (contactId: string) => void;
  onToggle: (contactId: string, monitored: boolean) => Promise<void>;
  onViewHistory: (contactId: string) => void;
  onUnblock: (contactId: string) => Promise<void>;
  initialLoadComplete: boolean;
  stickyTop?: ReactNode;
  stickyRef?: RefObject<HTMLDivElement | null>;
  isDesktop: boolean;
}

function sortedFiltered(contacts: Contact[], query: string): Contact[] {
  return contacts
    .filter((contact) => matchesQuery(contact, query))
    .slice()
    .sort((a, b) => (b.lastMessageAt ?? 0) - (a.lastMessageAt ?? 0) || a.name.localeCompare(b.name));
}

const SKELETON_ROW_COUNT = 8;
const FADE_RANGE_PX = 32;
const SEARCH_DEBOUNCE_MS = 150;

export function ContactList({ contacts, roster, strikeLimits, selectedId, onSelect, onToggle, onViewHistory, onUnblock, initialLoadComplete, stickyTop, stickyRef, isDesktop }: ContactListProps) {
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const listScrollRef = useRef<HTMLUListElement | null>(null);
  const monitoredIds = useMemo(() => new Set(roster.map((entry) => entry.id)), [roster]);
  const rosterById = useMemo(() => new Map(roster.map((entry) => [entry.id, entry])), [roster]);
  const debouncedQuery = useDebouncedValue(query, SEARCH_DEBOUNCE_MS);
  const filtered = useMemo(() => sortedFiltered(contacts, debouncedQuery.trim().toLowerCase()), [contacts, debouncedQuery]);
  // Contacts land before the roster does; rows drawn on that partial data would sit under the skeleton and then reshuffle.
  const moderated = useMemo(() => (initialLoadComplete ? filtered.filter((contact) => monitoredIds.has(contact.id)) : []), [filtered, monitoredIds, initialLoadComplete]);
  const others = useMemo(() => (initialLoadComplete ? filtered.filter((contact) => !monitoredIds.has(contact.id)) : []), [filtered, monitoredIds, initialLoadComplete]);
  const [listRef, setAnimationsEnabled] = useAutoAnimate(fadeAndSlide);
  const setListRef = useCallback(
    (element: HTMLUListElement | null) => {
      listScrollRef.current = element;
      listRef(element);
    },
    [listRef],
  );

  // On desktop the list scrolls inside a fixed pane; on mobile the whole pane scrolls and App drives `--fade` instead.
  const applyFade = useCallback((scroller: HTMLElement) => {
    rootRef.current?.style.setProperty('--fade', String(clamp01(scroller.scrollTop / FADE_RANGE_PX)));
  }, []);
  useScrollLinkedStyle(listScrollRef, isDesktop, applyFade);

  // Animations stay off until the first fetch settles, or auto-animate would play add/reorder for the whole list on every load.
  useEffect(() => {
    if (!initialLoadComplete) {
      setAnimationsEnabled(false);
      return;
    }
    const frame = requestAnimationFrame(() => setAnimationsEnabled(true));
    return () => cancelAnimationFrame(frame);
  }, [initialLoadComplete, setAnimationsEnabled]);

  return (
    <div ref={rootRef} className="flex flex-col lg:h-full">
      <div ref={stickyRef} className="relative z-20 flex-none bg-background pt-2 pb-4 max-lg:sticky max-lg:top-0 lg:pt-0 lg:pb-0">
        {stickyTop && <div className="pb-4">{stickyTop}</div>}
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            type="search"
            placeholder="Search by name or number"
            aria-label="Search by name or number"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="h-10 rounded-full border-transparent bg-group pr-4 pl-10 dark:bg-group [&::-webkit-search-cancel-button]:opacity-60 [&::-webkit-search-cancel-button]:grayscale"
          />
        </div>
        <div
          aria-hidden="true"
          style={{ opacity: 'var(--fade, 0)' }}
          className="pointer-events-none absolute inset-x-0 top-full h-8 bg-linear-to-b from-background to-transparent lg:mt-4"
        />
      </div>
      <div className="relative min-h-0 flex-1 lg:mt-4">
        <ul
          ref={setListRef}
          className="@container pb-28 lg:h-full lg:overflow-y-auto lg:pb-8"
          aria-label="Contacts"
          aria-busy={!initialLoadComplete}
        >
          {!initialLoadComplete && Array.from({ length: SKELETON_ROW_COUNT }, (_, i) => <ContactRowSkeleton key={`skeleton-${i}`} first={i === 0} last={i === SKELETON_ROW_COUNT - 1} />)}
          {initialLoadComplete && filtered.length === 0 && (
            <li className="py-6 text-center text-muted-foreground">{contacts.length === 0 ? 'No contacts to show.' : 'No contacts match your search.'}</li>
          )}
          {moderated.length > 0 && <SectionHeading key="heading-moderated" title="Moderated" count={moderated.length} />}
          {moderated.map((contact, index) => (
            <ContactRow
              key={contact.id}
              contact={contact}
              monitored={true}
              selected={contact.id === selectedId}
              first={index === 0}
              last={index === moderated.length - 1}
              onSelect={onSelect}
              entry={rosterById.get(contact.id)}
              strikeLimits={strikeLimits}
              onToggle={onToggle}
              onViewHistory={onViewHistory}
              onUnblock={onUnblock}
            />
          ))}
          {others.length > 0 && <SectionHeading key="heading-others" title="Other contacts" count={others.length} />}
          {others.map((contact, index) => (
            <ContactRow
              key={contact.id}
              contact={contact}
              monitored={false}
              selected={contact.id === selectedId}
              first={index === 0}
              last={index === others.length - 1}
              onSelect={onSelect}
              entry={rosterById.get(contact.id)}
              strikeLimits={strikeLimits}
              onToggle={onToggle}
              onViewHistory={onViewHistory}
              onUnblock={onUnblock}
            />
          ))}
        </ul>
      </div>
    </div>
  );
}

function SectionHeading({ title, count }: { title: string; count: number }) {
  return (
    <li className="flex items-baseline gap-2 px-4 pt-6 pb-2 first:pt-0">
      <span role="heading" aria-level={2} className="font-semibold">
        {title}
      </span>
      <span className="text-sm text-muted-foreground tabular-nums">{count}</span>
    </li>
  );
}
