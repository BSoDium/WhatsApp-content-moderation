import { useRef, useState } from 'react';

/**
 * What a switch shows while its change is being saved. The requested value is
 * held until the save settles, then dropped, so a refused change moves the
 * switch back to what the server holds.
 *
 * A change made during a save is sent once that save settles, so the last one wins.
 */
export function useRequestedChecked(checked: boolean, onCheckedChange: (checked: boolean) => void | Promise<unknown>) {
  const [requested, setRequested] = useState<boolean | null>(null);
  const latest = useRef(checked);
  const saving = useRef(false);

  async function request(next: boolean): Promise<void> {
    latest.current = next;
    setRequested(next);
    if (saving.current) return;
    saving.current = true;
    try {
      let sent: boolean;
      do {
        sent = latest.current;
        await onCheckedChange(sent);
      } while (latest.current !== sent);
    } finally {
      saving.current = false;
      setRequested(null);
    }
  }

  return { shown: requested ?? checked, saving: requested !== null, request };
}
