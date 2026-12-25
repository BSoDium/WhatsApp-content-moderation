import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from './api';
import { subscribeControlEvents } from './controlEvents';
import { mergeLatestEntries } from './mergeLatestEntries';
import type { AuditLogEntry, AuditLogPage, Feedback, FeedbackKind } from './types';

const SEARCH_DEBOUNCE_MS = 300;
// A restored message can change the rows around it: its warning, and the others that warning covered.
const INCIDENT_SPAN = 25;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function buildQuery(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value));
  }
  return search.toString();
}

interface UseActivityDataOptions {
  initialContactId: string | null;
}

export function useActivityData({ initialContactId }: UseActivityDataOptions) {
  const [contactId, setContactId] = useState(initialContactId ?? '');
  const [action, setAction] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [entries, setEntries] = useState<AuditLogEntry[]>([]);
  const [nextBefore, setNextBefore] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Bumped by every fetch and checked before applying a response, so an older response never clobbers a newer one.
  const requestSeq = useRef(0);
  const opened = useRef(false);
  const pagedPastFirst = useRef(false);

  useEffect(() => {
    const id = setTimeout(() => setSearch(searchInput.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [searchInput]);

  const fetchPage = useCallback(
    (before?: number) => apiFetch<AuditLogPage>(`/api/audit-log?${buildQuery({ contactId, action, search, before })}`),
    [contactId, action, search],
  );

  const loadPage = useCallback(async function loadPage() {
    const seq = ++requestSeq.current;
    setLoading(true);
    try {
      const page = await fetchPage();
      if (seq !== requestSeq.current) return;
      pagedPastFirst.current = false;
      setEntries(page.entries);
      setNextBefore(page.nextBefore);
      setError(null);
    } catch (err: unknown) {
      if (seq !== requestSeq.current) return;
      setError(errorMessage(err));
    } finally {
      if (seq === requestSeq.current) setLoading(false);
    }
  }, [fetchPage]);

  const refresh = useCallback(async function refresh() {
    const seq = ++requestSeq.current;
    // Only the first load swaps the rows for skeletons; a live update that did the same would collapse the list and reset the scroll position.
    const background = opened.current;
    if (!background) setLoading(true);
    try {
      const page = await fetchPage();
      if (seq !== requestSeq.current) return;
      opened.current = true;
      if (background) {
        setEntries((current) => mergeLatestEntries(current, page.entries, page.nextBefore === null));
        if (!pagedPastFirst.current) setNextBefore(page.nextBefore);
      } else {
        setEntries(page.entries);
        setNextBefore(page.nextBefore);
      }
      setError(null);
    } catch (err: unknown) {
      if (seq !== requestSeq.current) return;
      setError(errorMessage(err));
    } finally {
      if (seq === requestSeq.current) setLoading(false);
    }
  }, [fetchPage]);

  const loadMore = useCallback(async function loadMore() {
    if (nextBefore === null) return;
    const seq = ++requestSeq.current;
    setLoadingMore(true);
    try {
      const page = await fetchPage(nextBefore);
      if (seq !== requestSeq.current) return;
      pagedPastFirst.current = true;
      setEntries((prev) => [...prev, ...page.entries]);
      setNextBefore(page.nextBefore);
      setError(null);
    } catch (err: unknown) {
      if (seq !== requestSeq.current) return;
      setError(errorMessage(err));
    } finally {
      // Cleared even when a live refresh superseded this request, or the button would stay disabled for good.
      setLoadingMore(false);
    }
  }, [fetchPage, nextBefore]);

  const patchEntries = useCallback((patches: AuditLogEntry[]) => {
    const byId = new Map(patches.map((entry) => [entry.id, entry]));
    setEntries((current) => current.map((entry) => byId.get(entry.id) ?? entry));
  }, []);

  const setFeedback = useCallback((entryId: number, feedback: Feedback | null) => {
    setEntries((current) => current.map((entry) => (entry.id === entryId ? { ...entry, feedback } : entry)));
  }, []);

  const giveFeedback = useCallback(
    async function giveFeedback(entryId: number, kind: FeedbackKind, note?: string): Promise<void> {
      const { feedback } = await apiFetch<{ feedback: Feedback | null }>(`/api/audit-log/${entryId}/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, note }),
      });
      setFeedback(entryId, feedback);
      // The live update only refetches the first page, so rows paged in below it are brought up to date here.
      if (!feedback?.undo || !pagedPastFirst.current) return;
      try {
        patchEntries((await fetchPage(entryId + INCIDENT_SPAN)).entries);
      } catch (err: unknown) {
        console.error("Couldn't refresh the rows around a restored message", err);
      }
    },
    [fetchPage, patchEntries, setFeedback],
  );

  const removeFeedback = useCallback(
    async function removeFeedback(entryId: number): Promise<void> {
      await apiFetch(`/api/audit-log/${entryId}/feedback`, { method: 'DELETE' });
      setFeedback(entryId, null);
    },
    [setFeedback],
  );

  useEffect(() => {
    if (opened.current) loadPage();
    else refresh();
  }, [loadPage, refresh]);

  // Live audit-log entries while the page is shown.
  useEffect(
    () =>
      subscribeControlEvents({
        onTopic: (topic) => {
          if (topic === 'audit-log') refresh();
        },
      }),
    [refresh],
  );

  return {
    entries,
    nextBefore,
    loading,
    loadingMore,
    error,
    contactId,
    setContactId,
    action,
    setAction,
    searchInput,
    setSearchInput,
    refresh,
    loadMore,
    giveFeedback,
    removeFeedback,
  };
}
