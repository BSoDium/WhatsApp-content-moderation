import { useEffect, useState } from 'react';
import { apiFetch } from './api';
import { subscribeControlEvents } from './controlEvents';
import type { Setting } from './types';

export const SHADOW_MODE_KEY = 'SHADOW_MODE';

// `shadowMode` is false until the first response, so the banner never flashes on for a deployment that has it off.
export function useShadowMode(): { shadowMode: boolean; settled: boolean } {
  const [shadowMode, setShadowMode] = useState(false);
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    let cancelled = false;

    function refresh() {
      apiFetch<Setting[]>('/api/settings')
        .then((settings) => {
          const setting = settings.find((s) => s.key === SHADOW_MODE_KEY);
          if (!cancelled && setting) setShadowMode(setting.value === '1');
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setSettled(true);
        });
    }

    refresh();
    const unsubscribe = subscribeControlEvents({
      onTopic: (topic) => {
        if (topic === 'settings') refresh();
      },
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  return { shadowMode, settled };
}
