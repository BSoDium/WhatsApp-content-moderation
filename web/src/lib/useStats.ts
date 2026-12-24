import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from './api';
import { subscribeControlEvents } from './controlEvents';
import type { Stats } from './types';

// Block/unblock paths emit 'roster' rather than a block-specific topic, so these two
// cover every /api/stats field; 'contacts', 'settings' and 'policy' never change them.
const STATS_TOPICS = new Set(['roster', 'audit-log']);

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// Held by the app and shared by the pages that show it, so that switching between them doesn't load the same numbers again.
export function useStats() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);
  // A burst of SSE events fires overlapping refreshes that can resolve out of order; an
  // older response landing after a newer one must never clobber it.
  const requestSeq = useRef(0);

  const refresh = useCallback(async function refresh() {
    const seq = ++requestSeq.current;
    try {
      const result = await apiFetch<Stats>('/api/stats');
      if (seq !== requestSeq.current) return;
      setStats(result);
      setError(null);
    } catch (err: unknown) {
      if (seq !== requestSeq.current) return;
      // Deliberately leave `stats` untouched: a transient blip on a background refresh
      // shouldn't blank out numbers the operator was already looking at.
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(
    () =>
      subscribeControlEvents({
        onTopic: (topic) => {
          if (STATS_TOPICS.has(topic)) refresh();
        },
      }),
    [refresh],
  );

  return { stats, error, refresh };
}
