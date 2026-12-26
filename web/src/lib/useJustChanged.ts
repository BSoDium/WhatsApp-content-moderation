import { useEffect, useState } from 'react';

/** True from the render in which `value` changes until `durationMs` later, so that what changes with it can be given a transition. */
export function useJustChanged(value: unknown, durationMs: number): boolean {
  const [previous, setPrevious] = useState(value);
  const [changes, setChanges] = useState(0);
  const [settledChanges, setSettledChanges] = useState(0);

  if (previous !== value) {
    setPrevious(value);
    setChanges(changes + 1);
  }

  useEffect(() => {
    const timeoutId = setTimeout(() => setSettledChanges(changes), durationMs);
    return () => clearTimeout(timeoutId);
  }, [changes, durationMs]);

  return changes !== settledChanges;
}
