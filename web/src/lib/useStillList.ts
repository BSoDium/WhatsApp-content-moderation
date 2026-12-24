import { useCallback, useState } from 'react';
import { useFrozenWhile } from './useFrozenWhile';

// How long a switch takes to come to rest after it is let go. It also covers the click that follows a release, which would otherwise land on whichever contact moved under the finger.
const SWITCH_SETTLE_MS = 500;

/**
 * Keeps the list's data as it is while one of its switches is held or moving. A
 * new message or the change itself reorders the rows, which would pull a switch
 * out from under the finger, or away before it has come to rest. Changes are
 * still sent right away.
 */
export function useStillList<Data>(data: Data, onToggle: (contactId: string, monitored: boolean) => Promise<void>) {
  const [switchesInUse, setSwitchesInUse] = useState(0);

  const releaseOnceSettled = useCallback(
    () =>
      new Promise<void>((resolve) => {
        setTimeout(() => {
          setSwitchesInUse((count) => count - 1);
          resolve();
        }, SWITCH_SETTLE_MS);
      }),
    [],
  );

  const setHeld = useCallback(
    (held: boolean): void => {
      if (held) setSwitchesInUse((count) => count + 1);
      else void releaseOnceSettled();
    },
    [releaseOnceSettled],
  );

  const toggle = useCallback(
    async (contactId: string, monitored: boolean): Promise<void> => {
      setSwitchesInUse((count) => count + 1);
      await Promise.all([onToggle(contactId, monitored), releaseOnceSettled()]);
    },
    [onToggle, releaseOnceSettled],
  );

  return { still: useFrozenWhile(data, switchesInUse > 0), toggle, setHeld };
}
