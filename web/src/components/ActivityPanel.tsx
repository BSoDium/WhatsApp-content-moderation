import { Page } from './Page';
import { StatsCards } from './StatsCards';
import { MessageExplorer } from './MessageExplorer';
import { ErrorBanner } from './ErrorBanner';
import { useActivityData } from '@/lib/useActivityData';
import type { Contact } from '@/lib/types';

interface ActivityPanelProps {
  initialContactId: string | null;
  contacts: Contact[];
  isDesktop: boolean;
}

// Remounted via a `key` in App.tsx so asking for another contact's history starts from fresh filters.
export function ActivityPanel({ initialContactId, contacts, isDesktop }: ActivityPanelProps) {
  const { stats, entries, nextBefore, loading, loadingMore, error, contactId, setContactId, action, setAction, searchInput, setSearchInput, refresh, loadMore } =
    useActivityData({ initialContactId });

  return (
    <Page label="Moderation activity" isDesktop={isDesktop}>
      {error && <ErrorBanner error={{ title: 'Could not load activity', description: error, retry: refresh }} onDismiss={() => {}} />}
      <StatsCards stats={stats} />
      <MessageExplorer
        contacts={contacts}
        entries={entries}
        loading={loading}
        loadingMore={loadingMore}
        hasMore={nextBefore !== null}
        contactId={contactId}
        onContactIdChange={setContactId}
        action={action}
        onActionChange={setAction}
        searchInput={searchInput}
        onSearchInputChange={setSearchInput}
        onLoadMore={loadMore}
      />
    </Page>
  );
}
