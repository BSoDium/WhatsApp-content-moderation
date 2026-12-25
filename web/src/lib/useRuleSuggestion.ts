import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from './api';
import { subscribeControlEvents } from './controlEvents';
import type { RuleSuggestionStatus } from './types';

const PATH = '/api/rules/suggestion';

/** The server's one rule suggestion, live over SSE. It runs there, so leaving the page or locking the phone doesn't stop it. */
export function useRuleSuggestion() {
  const [status, setStatus] = useState<RuleSuggestionStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Answers can arrive out of order, and only the last one asked for is current.
  const latest = useRef(0);

  const request = useCallback(async function request(init?: Parameters<typeof apiFetch>[1]): Promise<void> {
    const id = ++latest.current;
    try {
      const next = await apiFetch<RuleSuggestionStatus>(PATH, init);
      if (id !== latest.current) return;
      setStatus(next);
      setError(null);
    } catch (err: unknown) {
      if (id !== latest.current) return;
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    void request();
    return subscribeControlEvents({
      onTopic: (topic) => {
        if (topic === 'rule-suggestion' || topic === 'settings') void request();
      },
    });
  }, [request]);

  return {
    status,
    error,
    start: (scope: string) => request({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ scope }) }),
    discard: () => request({ method: 'DELETE' }),
  };
}
