import { useEffect, useState } from 'react';
import { apiFetch } from './api';
import { subscribeControlEvents } from './controlEvents';
import { DEFAULT_STRIKE_LIMITS, strikeLimitsFromSettings, type StrikeLimits } from './strikeLimits';
import type { Setting } from './types';

export function useStrikeLimits(): StrikeLimits {
  const [limits, setLimits] = useState(DEFAULT_STRIKE_LIMITS);

  useEffect(() => {
    let cancelled = false;

    function refresh() {
      apiFetch<Setting[]>('/api/settings')
        .then((settings) => {
          if (!cancelled) setLimits(strikeLimitsFromSettings(settings));
        })
        .catch(() => {});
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

  return limits;
}
