import { KeepPlace } from './KeepPlace';
import { GhostSwap } from './GhostSwap';
import { Page } from './Page';
import { MessagesGhost } from './PageGhosts';
import { PHONE_TITLE_BAR_PX } from './PhoneTitleBar';
import { StatsCards } from './StatsCards';
import { MessageExplorer } from './MessageExplorer';
import { ErrorBanner } from './ErrorBanner';
import { useActivityData } from '@/lib/useActivityData';
import type { Contact, Stats } from '@/lib/types';

interface ActivityPanelProps {
  initialContactId: string | null;
  contacts: Contact[];
  isDesktop: boolean;
  // See `GhostSwap`. The tiles above the messages can follow the width themselves.
  ghosted?: boolean;
  stats: Stats | null;
  statsError: string | null;
  onRefreshStats: () => void;
}

// Remounted via a `key` in App.tsx so asking for another contact's history starts from fresh filters.
export function ActivityPanel({ initialContactId, contacts, isDesktop, ghosted = false, stats, statsError, onRefreshStats }: ActivityPanelProps) {
  const { entries, nextBefore, loading, loadingMore, error, contactId, setContactId, action, setAction, searchInput, setSearchInput, refresh, loadMore, giveFeedback, removeFeedback } =
    useActivityData({ initialContactId });

  const loadError = error ?? statsError;

  function retry() {
    void refresh();
    onRefreshStats();
  }

  return (
    <Page label="Moderation activity" isDesktop={isDesktop}>
      <KeepPlace coveredTopPx={isDesktop ? 0 : PHONE_TITLE_BAR_PX}>
        {loadError && <ErrorBanner error={{ title: "Couldn't load activity", description: loadError, retry }} />}
        <StatsCards stats={stats} />
        <GhostSwap ghosted={ghosted} ghost={<MessagesGhost />}>
          <div className="animate-in duration-200 fade-in-0">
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
              onGiveFeedback={giveFeedback}
              onRemoveFeedback={removeFeedback}
            />
          </div>
        </GhostSwap>
      </KeepPlace>
    </Page>
  );
}
