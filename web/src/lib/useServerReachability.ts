import { useCallback, useEffect, useRef, useState } from 'react';
import { onConnectionTrouble, probeServer, type UnreachableReason } from './serverReachability';

const RETRY_MS = 5000;
// A phone waking up, or a restarting container, drops a request or two. Once the app has been reached, one failure is not worth covering the page for.
const CONFIRM_DELAY_MS = 1500;
const FAILURES_TO_CONFIRM = 2;

interface ServerReachability {
  problem: UnreachableReason | null;
  // Whether the server has answered at least once since the page loaded.
  reached: boolean;
  retry: () => Promise<void>;
}

/** Probes on load and whenever a request fails, then keeps probing until the server answers. Nothing is polled while all is well. */
export function useServerReachability(): ServerReachability {
  const [problem, setProblem] = useState<UnreachableReason | null>(null);
  const [reached, setReached] = useState(false);
  const checkRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    let cancelled = false;
    let hasReached = false;
    let failures = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let inFlight: Promise<void> | null = null;

    async function probe() {
      const result = await probeServer();
      inFlight = null;
      if (cancelled) return;
      if (result.ok) {
        failures = 0;
        hasReached = true;
        setReached(true);
        setProblem(null);
        return;
      }
      failures += 1;
      const confirmed = !hasReached || failures >= FAILURES_TO_CONFIRM;
      if (confirmed) setProblem(result.reason);
      timer = setTimeout(checkIfVisible, confirmed ? RETRY_MS : CONFIRM_DELAY_MS);
    }

    function check(): Promise<void> {
      clearTimeout(timer);
      inFlight ??= probe();
      return inFlight;
    }

    // Returning to the tab checks again, so a hidden one has no reason to keep trying.
    function checkIfVisible() {
      if (!document.hidden) void check();
    }

    function recheckAfterFailure() {
      if (failures > 0) checkIfVisible();
    }

    function checkIfHealthy() {
      if (failures === 0) void check();
    }

    checkRef.current = check;
    void check();
    const stopListening = onConnectionTrouble(checkIfHealthy);
    window.addEventListener('online', recheckAfterFailure);
    window.addEventListener('offline', checkIfHealthy);
    document.addEventListener('visibilitychange', recheckAfterFailure);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      stopListening();
      window.removeEventListener('online', recheckAfterFailure);
      window.removeEventListener('offline', checkIfHealthy);
      document.removeEventListener('visibilitychange', recheckAfterFailure);
    };
  }, []);

  const retry = useCallback(() => checkRef.current(), []);
  return { problem, reached, retry };
}
