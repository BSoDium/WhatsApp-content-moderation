export type UnreachableReason = 'device-offline' | 'no-route' | 'server-down';
export type ProbeResult = { ok: true } | { ok: false; reason: UnreachableReason };

const PROBE_PATH = '/api/status';
// With Tailscale off, packets to a tailnet address can vanish instead of being refused, so the browser would wait for minutes.
const PROBE_TIMEOUT_MS = 4000;
// What a proxy such as Tailscale Serve answers when it is up but the app behind it is not.
const GATEWAY_STATUSES = new Set([502, 503, 504]);
const TAILNET_HOST_SUFFIX = '.ts.net';

const troubleListeners = new Set<() => void>();

export function isGatewayStatus(status: number): boolean {
  return GATEWAY_STATUSES.has(status);
}

export function isTailnetHost(hostname: string): boolean {
  return hostname.endsWith(TAILNET_HOST_SUFFIX);
}

/** Says that a request got no answer from the app. It is only a hint: listeners probe before they conclude anything. */
export function reportConnectionTrouble(): void {
  for (const listener of troubleListeners) listener();
}

export function onConnectionTrouble(listener: () => void): () => void {
  troubleListeners.add(listener);
  return () => {
    troubleListeners.delete(listener);
  };
}

/** Never rejects. Any answer from the app itself counts as reachable, an error status included. */
export async function probeServer(): Promise<ProbeResult> {
  try {
    const res = await fetch(PROBE_PATH, { cache: 'no-store', signal: AbortSignal.timeout(PROBE_TIMEOUT_MS) });
    return isGatewayStatus(res.status) ? { ok: false, reason: 'server-down' } : { ok: true };
  } catch {
    return { ok: false, reason: navigator.onLine ? 'no-route' : 'device-offline' };
  }
}
