import { useEffect, useState } from 'react';
import { apiFetch } from './api';
import type { ServerStatus, WhatsAppOutage } from './types';

export function useWhatsAppOutage(): WhatsAppOutage | null {
  const [outage, setOutage] = useState<WhatsAppOutage | null>(null);

  useEffect(() => {
    let cancelled = false;

    function refresh() {
      apiFetch<ServerStatus>('/api/status')
        .then(({ whatsapp }) => {
          if (!cancelled) setOutage(whatsapp.outage);
        })
        .catch(() => {});
    }

    refresh();
    const events = new EventSource('/api/events');
    // Also on every reconnect of the stream: a change while it was down was never announced.
    events.onopen = refresh;
    events.onmessage = (event) => {
      if (event.data === 'whatsapp') refresh();
    };
    return () => {
      cancelled = true;
      events.close();
    };
  }, []);

  return outage;
}
