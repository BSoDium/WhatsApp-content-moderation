import { useCallback, useLayoutEffect, useRef } from 'react';

/** Keeps one identity for an event handler while always running its latest version, so passing it down doesn't defeat `memo`. Not for calling during render. */
export function useStableCallback<Args extends unknown[], Result>(callback: (...args: Args) => Result): (...args: Args) => Result {
  const latest = useRef(callback);
  useLayoutEffect(() => {
    latest.current = callback;
  });
  return useCallback((...args: Args) => latest.current(...args), []);
}
