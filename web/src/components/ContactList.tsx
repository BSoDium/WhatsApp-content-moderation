import { memo, useCallback, useMemo, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { matchesQuery } from '@/lib/contact';
import { clamp01, useScrollLinkedStyle } from '@/lib/useScrollLinkedStyle';
import { cn } from '@/lib/utils';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { useStillList } from '@/lib/useStillList';
import { ContactColumn } from './ContactColumn';
import { ContactListEmpty } from './ContactListEmpty';
import { ContactRow, ContactRowSkeletons, ROW_HEIGHT_REM } from './ContactRow';
import { ContactSearch } from './ContactSearch';
import { OverlayScrollArea } from './OverlayScrollArea';
import { VirtualList } from './VirtualList';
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
  onBlock: (contactId: string, unblockAt: number | null) => Promise<void>;
  onUnblock: (contactId: string) => Promise<void>;
  initialLoadComplete: boolean;
  // What scrolls the list on phones, and what stays on top of it there.
  scrollerRef: RefObject<HTMLElement | null>;
  stickyRef: RefObject<HTMLDivElement | null>;
  isDesktop: boolean;
  // Moderated and other contacts side by side, each scrolling on its own, with the search field moved out to `searchSlot`.
  columns?: boolean;
  searchSlot?: HTMLElement | null;
}

function sortedFiltered(contacts: Contact[], query: string): Contact[] {
  return contacts
    .filter((contact) => matchesQuery(contact, query))
    .slice()
    .sort((a, b) => (b.lastMessageAt ?? 0) - (a.lastMessageAt ?? 0) || a.name.localeCompare(b.name));
}

interface ContactItem {
  kind: 'contact';
  key: string;
  heightRem: number;
  contact: Contact;
  monitored: boolean;
  // Position within its section.
  index: number;
  count: number;
}

interface HeadingItem {
  kind: 'heading';
  key: string;
  heightRem: number;
  title: string;
  count: number;
  first: boolean;
}

type ListItem = ContactItem | HeadingItem;

const FIRST_HEADING_HEIGHT_REM = 2;
const HEADING_HEIGHT_REM = 3.5;

function contactItems(section: Contact[], monitored: boolean): ContactItem[] {
  return section.map((contact, index) => ({ kind: 'contact', key: contact.id, heightRem: ROW_HEIGHT_REM, contact, monitored, index, count: section.length }));
}

function headingItem(key: string, title: string, count: number, first: boolean): HeadingItem {
  return { kind: 'heading', key, heightRem: first ? FIRST_HEADING_HEIGHT_REM : HEADING_HEIGHT_REM, title, count, first };
}

const FADE_RANGE_PX = 32;
const SEARCH_DEBOUNCE_MS = 150;

// Memoized because a page switch re-renders App several times while the panes move, and sorting and laying out thousands of contacts is work of its own.
export const ContactList = memo(function ContactList({ contacts: latestContacts, roster: latestRoster, strikeLimits, selectedId, onSelect, onToggle, onViewHistory, onBlock, onUnblock, initialLoadComplete, scrollerRef, stickyRef, isDesktop, columns = false, searchSlot = null }: ContactListProps) {
  const latest = useMemo(() => ({ contacts: latestContacts, roster: latestRoster }), [latestContacts, latestRoster]);
  const { still, toggle, setHeld } = useStillList(latest, onToggle);
  const { contacts, roster } = still;
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const monitoredIds = useMemo(() => new Set(roster.map((entry) => entry.id)), [roster]);
  const rosterById = useMemo(() => new Map(roster.map((entry) => [entry.id, entry])), [roster]);
  const debouncedQuery = useDebouncedValue(query, SEARCH_DEBOUNCE_MS);
  const filtered = useMemo(() => sortedFiltered(contacts, debouncedQuery.trim().toLowerCase()), [contacts, debouncedQuery]);
  // Contacts land before the roster does; rows drawn on that partial data would sit under the skeleton and then reshuffle.
  const moderated = useMemo(() => (initialLoadComplete ? filtered.filter((contact) => monitoredIds.has(contact.id)) : []), [filtered, monitoredIds, initialLoadComplete]);
  const others = useMemo(() => (initialLoadComplete ? filtered.filter((contact) => !monitoredIds.has(contact.id)) : []), [filtered, monitoredIds, initialLoadComplete]);
  const moderatedItems = useMemo(() => contactItems(moderated, true), [moderated]);
  const otherItems = useMemo(() => contactItems(others, false), [others]);
  const allItems = useMemo<ListItem[]>(
    () => [
      ...(moderatedItems.length > 0 ? [headingItem('heading-moderated', 'Moderated', moderatedItems.length, true)] : []),
      ...moderatedItems,
      ...(otherItems.length > 0 ? [headingItem('heading-others', 'Other contacts', otherItems.length, moderatedItems.length === 0)] : []),
      ...otherItems,
    ],
    [moderatedItems, otherItems],
  );
  // On desktop the list scrolls inside a fixed pane; on mobile the whole pane scrolls and App drives `--fade` instead.
  const applyFade = useCallback((scroller: HTMLElement) => {
    rootRef.current?.style.setProperty('--fade', String(clamp01(scroller.scrollTop / FADE_RANGE_PX)));
  }, []);
  useScrollLinkedStyle(viewportRef, isDesktop && !columns, applyFade);

  // Neither the first load nor another search is a reorder: the whole list is new.
  const contentKey = initialLoadComplete ? `loaded:${debouncedQuery}` : 'loading';

  // On phones an open contact covers the list.
  const search = <ContactSearch query={query} onQueryChange={setQuery} takesFindShortcut={isDesktop || selectedId === null} />;

  function renderItem(item: ListItem) {
    if (item.kind === 'heading') return <SectionHeading key={item.key} id={item.key} title={item.title} count={item.count} first={item.first} />;
    const { contact, monitored, index, count } = item;
    return (
      <ContactRow
        key={contact.id}
        contact={contact}
        monitored={monitored}
        selected={contact.id === selectedId}
        index={index}
        count={count}
        onSelect={onSelect}
        entry={rosterById.get(contact.id)}
        strikeLimits={strikeLimits}
        onToggle={toggle}
        onSwitchHeld={setHeld}
        onViewHistory={onViewHistory}
        onBlock={onBlock}
        onUnblock={onUnblock}
      />
    );
  }

  const searchedFor = debouncedQuery.trim();
  const nobodyToShow = initialLoadComplete && filtered.length === 0;

  if (columns) {
    const searching = searchedFor !== '';
    return (
      <>
        {searchSlot && createPortal(search, searchSlot)}
        {nobodyToShow ? (
          <ContactListEmpty query={searchedFor} />
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-2 gap-3 pt-2">
            <ContactColumn title="Moderated" rows={moderatedItems} renderRow={renderItem} loading={!initialLoadComplete} contentKey={contentKey} emptyText={searching ? 'No matches here.' : 'Nobody yet. Flip a switch to moderate a contact.'} />
            <ContactColumn title="Other contacts" rows={otherItems} renderRow={renderItem} loading={!initialLoadComplete} contentKey={contentKey} emptyText={searching ? 'No matches here.' : 'No other contacts.'} />
          </div>
        )}
      </>
    );
  }

  return (
    <div ref={rootRef} className="flex flex-col lg:min-h-0 lg:flex-1">
      <div ref={stickyRef} className="relative z-20 flex-none bg-background pt-2 pb-4 max-lg:sticky max-lg:top-11 lg:pt-0 lg:pb-0">
        {search}
        <div
          aria-hidden="true"
          style={{ opacity: 'var(--fade, 0)' }}
          className="pointer-events-none absolute inset-x-0 top-full h-8 bg-linear-to-b from-background to-transparent lg:mt-4"
        />
      </div>
      <div className="relative min-h-0 flex-1 lg:mt-4">
        <OverlayScrollArea desktopOnly viewportRef={viewportRef} className="lg:h-full">
          <VirtualList
            rows={allItems}
            renderRow={renderItem}
            scrollerRef={isDesktop ? viewportRef : scrollerRef}
            stickyRef={isDesktop ? undefined : stickyRef}
            contentKey={contentKey}
            label="Contacts"
            busy={!initialLoadComplete}
            className="@container relative pb-[calc(7rem+var(--safe-bottom)+var(--pill-room,0px))] lg:pb-[calc(2rem+var(--safe-bottom)+var(--pill-room,0px))]"
          >
            {!initialLoadComplete && <ContactRowSkeletons />}
            {nobodyToShow && (
              <li>
                <ContactListEmpty query={searchedFor} />
              </li>
            )}
          </VirtualList>
        </OverlayScrollArea>
      </div>
    </div>
  );
});

function SectionHeading({ id, title, count, first }: { id: string; title: string; count: number; first: boolean }) {
  return (
    <li data-reorder-key={id} className={cn('flex items-baseline gap-2 px-4 pb-2', first ? 'h-8' : 'h-14 pt-6')}>
      <span role="heading" aria-level={2} className="font-semibold">
        {title}
      </span>
      <span className="text-sm text-muted-foreground tabular-nums">{count}</span>
    </li>
  );
}
