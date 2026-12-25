import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from './api';
import { subscribeControlEvents } from './controlEvents';
import type { RuleSuggestionStatus } from './types';

const PATH = '/api/rules/suggestion';

export interface SuggestionError {
  title: string;
  detail: string;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** The server's one rule suggestion, live over SSE. It runs there, so leaving the page or locking the phone doesn't stop it. */
export function useRuleSuggestion(scope: string) {
  const path = `${PATH}?scope=${encodeURIComponent(scope)}`;
  const [status, setStatus] = useState<RuleSuggestionStatus | null>(null);
  const [loadError, setLoadError] = useState<SuggestionError | null>(null);
  const [actionError, setActionError] = useState<SuggestionError | null>(null);
  const acting = useRef(false);

  // Answers can arrive out of order, and only the last one asked for is current.
  const latest = useRef(0);

  const request = useCallback(async function request(init?: Parameters<typeof apiFetch>[1]): Promise<void> {
    const id = ++latest.current;
    const next = await apiFetch<RuleSuggestionStatus>(path, init);
    if (id !== latest.current) return;
    setStatus(next);
    setLoadError(null);
  }, [path]);

  const refresh = useCallback(
    async function refresh(): Promise<void> {
      try {
        await request();
      } catch (err: unknown) {
        console.error('Could not load the rule suggestion', err);
        setLoadError({ title: 'Not loaded', detail: errorMessage(err) });
      }
    },
    [request],
  );

  async function act(failure: string, init: Parameters<typeof apiFetch>[1]): Promise<void> {
    if (acting.current) return;
    acting.current = true;
    setActionError(null);
    try {
      await request(init);
    } catch (err: unknown) {
      console.error(failure, err);
      setActionError({ title: failure, detail: errorMessage(err) });
    } finally {
      acting.current = false;
    }
  }

  useEffect(() => {
    void refresh();
    return subscribeControlEvents({
      onTopic: (topic) => {
        if (topic === 'rule-suggestion') setActionError(null);
        if (topic === 'rule-suggestion' || topic === 'settings') void refresh();
      },
    });
  }, [refresh]);

  return {
    status,
    // Once there is something to show, a failed background refresh is only logged: the next event asks again.
    loadError: status ? null : loadError,
    actionError,
    refresh,
    start: () => act('Not started', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ scope }) }),
    cancel: () => act('Not cancelled', { method: 'DELETE' }),
    discard: () => act('Not discarded', { method: 'DELETE' }),
  };
}
