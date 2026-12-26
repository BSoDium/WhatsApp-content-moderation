import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from './api';
import { subscribeControlEvents } from './controlEvents';
import { trackSave, type SaveResult } from './saveFeedback';
import type { Setting } from './types';

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// Fetches on mount and stays live via SSE, so an edit from another browser tab shows up without reopening the page.
export function usePolicy() {
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async function refresh() {
    setLoading(true);
    try {
      const result = await apiFetch<{ text: string }>('/api/policy');
      setText(result.text);
      setError(null);
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  const save = useCallback(async function save(nextText: string): Promise<SaveResult<void>> {
    try {
      const result = await apiFetch<{ text: string }>('/api/policy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: nextText }),
      });
      setText(result.text);
      return { ok: true, value: undefined };
    } catch (err: unknown) {
      console.error('Could not save the policy', err);
      return { ok: false, reason: errorMessage(err) };
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(
    () =>
      subscribeControlEvents({
        onTopic: (topic) => {
          if (topic === 'policy') refresh();
        },
      }),
    [refresh],
  );

  return { text, loading, error, refresh, save };
}

export function settingSaveKey(key: string): string {
  return `setting:${key}`;
}

export const MODEL_CHAIN_SAVE_KEY = settingSaveKey('LLM_MODEL');

function postJson(path: string, body: object): Promise<unknown> {
  return apiFetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
}

export function useSettingsList() {
  const [settings, setSettings] = useState<Setting[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingKeys, setPendingKeys] = useState(() => new Set<string>());
  // A secret is only ever listed as a mask, so replacing one leaves the settings unchanged; this tells that it happened.
  const [secretSaves, setSecretSaves] = useState(0);
  const hasLoaded = useRef(false);

  const refresh = useCallback(async function refresh() {
    // Only the first load swaps the list for a loading state; a background refresh would unmount every section and reset the scroll position.
    if (!hasLoaded.current) setLoading(true);
    try {
      setSettings(await apiFetch<Setting[]>('/api/settings'));
      hasLoaded.current = true;
      setError(null);
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  const save = useCallback(
    async function save(setting: Setting, value: string): Promise<boolean> {
      const { ok } = await trackSave({
        key: settingSaveKey(setting.key),
        failureMessage: `Couldn't save ${setting.label}`,
        run: async () => {
          setPendingKeys((prev) => new Set(prev).add(setting.key));
          try {
            await postJson(`/api/settings/${encodeURIComponent(setting.key)}`, { value });
            if (setting.secret) setSecretSaves((count) => count + 1);
            await refresh();
          } finally {
            setPendingKeys((prev) => {
              const next = new Set(prev);
              next.delete(setting.key);
              return next;
            });
          }
        },
      });
      return ok;
    },
    [refresh],
  );

  const saveModelChain = useCallback(
    async function saveModelChain(models: string[]): Promise<boolean> {
      const { ok } = await trackSave({
        key: MODEL_CHAIN_SAVE_KEY,
        failureMessage: "Couldn't save your models",
        run: async () => {
          await postJson('/api/llm/model-chain', { models });
          await refresh();
        },
      });
      return ok;
    },
    [refresh],
  );

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(
    () =>
      subscribeControlEvents({
        onTopic: (topic) => {
          if (topic === 'settings') refresh();
        },
      }),
    [refresh],
  );

  return { settings, loading, error, pendingKeys, secretSaves, refresh, save, saveModelChain };
}
