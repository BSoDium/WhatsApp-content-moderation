import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from './api';
import type { ClassifierExchange } from './types';

interface ClassifierTrace {
  exchanges: ClassifierExchange[] | null;
  error: string | null;
  reload: () => Promise<void>;
}

/** The model calls recorded behind an activity entry, loaded when the component mounts. */
export function useClassifierTrace(entryId: number): ClassifierTrace {
  const [exchanges, setExchanges] = useState<ClassifierExchange[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setExchanges((await apiFetch<{ exchanges: ClassifierExchange[] }>(`/api/audit-log/${entryId}/trace`)).exchanges);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [entryId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { exchanges, error, reload };
}
