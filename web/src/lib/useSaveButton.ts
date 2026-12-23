import { useCallback, useEffect, useRef, useState } from 'react';
import { SAVED_CONFIRMATION_MS, type SaveResult } from './saveFeedback';

export type SaveButtonState = 'idle' | 'saving' | 'saved' | 'error';

/** The state behind a `SaveButton`: what it shows, and why the last save failed. */
export function useSaveButton() {
  const [state, setState] = useState<SaveButtonState>('idle');
  const [reason, setReason] = useState<string | null>(null);
  const savedTimeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(savedTimeout.current), []);

  const reset = useCallback(() => {
    clearTimeout(savedTimeout.current);
    setState('idle');
    setReason(null);
  }, []);

  const run = useCallback(
    async function run(save: () => Promise<SaveResult<unknown>>): Promise<boolean> {
      reset();
      setState('saving');
      const result = await save();
      if (!result.ok) {
        setReason(result.reason);
        setState('error');
        return false;
      }
      setState('saved');
      savedTimeout.current = setTimeout(() => setState('idle'), SAVED_CONFIRMATION_MS);
      return true;
    },
    [reset],
  );

  return { state, reason, run, reset };
}
