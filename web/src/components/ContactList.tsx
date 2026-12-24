import { memo, useCallback, useMemo, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { matchesQuery } from '@/lib/contact';
import { clamp01, useScrollLinkedStyle } from '@/lib/useScrollLinkedStyle';
import { useListReorder } from '@/lib/useListReorder';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { ContactColumn } from './ContactColumn';
import { ContactRow, ContactRowSkeletons } from './ContactRow';
import { ContactSearch } from './ContactSearch';
import { OverlayScrollArea } from './OverlayScrollArea';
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

const FADE_RANGE_PX = 32;
const SEARCH_DEBOUNCE_MS = 150;

// Memoized because a page switch re-renders App several times while the panes move, and this list can be hundreds of rows long.
export const ContactList = memo(function ContactList({ contacts, roster, strikeLimits, selectedId, onSelect, onToggle, onViewHistory, onBlock, onUnblock, initialLoadComplete, scrollerRef, stickyRef, isDesktop, columns = false, searchSlot = null }: ContactListProps) {
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const monitoredIds = useMemo(() => new Set(roster.map((entry) => entry.id)), [roster]);
  const rosterById = useMemo(() => new Map(roster.map((entry) => [entry.id, entry])), [roster]);
  const debouncedQuery = useDebouncedValue(query, SEARCH_DEBOUNCE_MS);
  const filtered = useMemo(() => sortedFiltered(contacts, debouncedQuery.trim().toLowerCase()), [contacts, debouncedQuery]);
  // Contacts land before the roster does; rows drawn on that partial data would sit under the skeleton and then reshuffle.
  const moderated = useMemo(() => (initialLoadComplete ? filtered.filter((contact) => monitoredIds.has(contact.id)) : []), [filtered, monitoredIds, initialLoadComplete]);
  const others = useMemo(() => (initialLoadComplete ? filtered.filter((contact) => !monitoredIds.has(contact.id)) : []), [filtered, monitoredIds, initialLoadComplete]);
  // On desktop the list scrolls inside a fixed pane; on mobile the whole pane scrolls and App drives `--fade` instead.
  const applyFade = useCallback((scroller: HTMLElement) => {
    rootRef.current?.style.setProperty('--fade', String(clamp01(scroller.scrollTop / FADE_RANGE_PX)));
  }, []);
  useScrollLinkedStyle(viewportRef, isDesktop && !columns, applyFade);

  // Neither the first load nor another search is a reorder: the whole list is new.
  const contentKey = initialLoadComplete ? `loaded:${debouncedQuery}` : 'loading';
  useListReorder(listRef, { scrollerRef: isDesktop ? viewportRef : scrollerRef, stickyRef: isDesktop ? undefined : stickyRef, contentKey });

  const search = <ContactSearch query={query} onQueryChange={setQuery} />;

  function renderRows(section: Contact[], monitored: boolean) {
    return section.map((contact, index) => (
      <ContactRow
        key={contact.id}
        contact={contact}
        monitored={monitored}
        selected={contact.id === selectedId}
        first={index === 0}
        last={index === section.length - 1}
        onSelect={onSelect}
        entry={rosterById.get(contact.id)}
        strikeLimits={strikeLimits}
        onToggle={onToggle}
        onViewHistory={onViewHistory}
        onBlock={onBlock}
        onUnblock={onUnblock}
      />
    ));
  }

  if (columns) {
    const searching = debouncedQuery.trim() !== '';
    return (
      <>
        {searchSlot && createPortal(search, searchSlot)}
        <div className="grid min-h-0 flex-1 grid-cols-2 gap-3 pt-2">
          <ContactColumn title="Moderated" count={moderated.length} loading={!initialLoadComplete} contentKey={contentKey} emptyText={searching ? 'No matches here.' : 'Nobody yet. Flip a switch to moderate a contact.'}>
            {renderRows(moderated, true)}
          </ContactColumn>
          <ContactColumn title="Other contacts" count={others.length} loading={!initialLoadComplete} contentKey={contentKey} emptyText={searching ? 'No matches here.' : 'No other contacts.'}>
            {renderRows(others, false)}
          </ContactColumn>
        </div>
      </>
    );
  }

  return (
    <div ref={rootRef} className="flex flex-col lg:min-h-0 lg:flex-1">
      <div ref={stickyRef} className="relative z-20 flex-none bg-background pt-2 pb-4 max-lg:sticky max-lg:top-0 lg:pt-0 lg:pb-0">
        {search}
        <div
          aria-hidden="true"
          style={{ opacity: 'var(--fade, 0)' }}
          className="pointer-events-none absolute inset-x-0 top-full h-8 bg-linear-to-b from-background to-transparent lg:mt-4"
        />
      </div>
      <div className="relative min-h-0 flex-1 lg:mt-4">
        <OverlayScrollArea desktopOnly viewportRef={viewportRef} className="lg:h-full">
          <ul
            ref={listRef}
            className="@container relative pb-[calc(7rem+var(--save-failure-room,0px))] lg:pb-[calc(2rem+var(--save-failure-room,0px))]"
            aria-label="Contacts"
            aria-busy={!initialLoadComplete}
          >
            {!initialLoadComplete && <ContactRowSkeletons />}
            {initialLoadComplete && filtered.length === 0 && (
              <li className="py-6 text-center text-muted-foreground">{contacts.length === 0 ? 'No contacts to show.' : 'No contacts match your search.'}</li>
            )}
            {moderated.length > 0 && <SectionHeading key="heading-moderated" id="heading-moderated" title="Moderated" count={moderated.length} />}
            {renderRows(moderated, true)}
            {others.length > 0 && <SectionHeading key="heading-others" id="heading-others" title="Other contacts" count={others.length} />}
            {renderRows(others, false)}
          </ul>
        </OverlayScrollArea>
      </div>
    </div>
  );
});

function SectionHeading({ id, title, count }: { id: string; title: string; count: number }) {
  return (
    <li data-reorder-key={id} className="flex items-baseline gap-2 px-4 pt-6 pb-2 first:pt-0">
      <span role="heading" aria-level={2} className="font-semibold">
        {title}
      </span>
      <span className="text-sm text-muted-foreground tabular-nums">{count}</span>
    </li>
  );
}
