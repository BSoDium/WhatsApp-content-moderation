export type UnreachableReason = 'device-offline' | 'no-route' | 'server-down';
export type ProbeResult = { ok: true } | { ok: false; reason: UnreachableReason };

const PROBE_PATH = '/api/status';
// With Tailscale off, packets to a tailnet address can vanish instead of being refused, so the browser would wait for minutes.
const PROBE_TIMEOUT_MS = 4000;
// What a proxy such as Tailscale Serve answers when it is up but the app behind it is not.
const GATEWAY_STATUSES = new Set([502, 503, 504]);
const TAILNET_HOST_SUFFIX = '.ts.net';
// On the public internet, so it answers with Tailscale off too. Over HTTPS the answer is a short 404, which does as well as any other.
const INTERNET_CHECK_URL = 'https://controlplane.tailscale.com/generate_204';
const INTERNET_CHECK_TIMEOUT_MS = 3000;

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

async function mayReachInternet(): Promise<boolean> {
  try {
    await fetch(INTERNET_CHECK_URL, {
      mode: 'no-cors',
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(INTERNET_CHECK_TIMEOUT_MS),
    });
    return true;
  } catch (err) {
    // Without a network the request fails at once. A slow one proves nothing, and Tailscale is then the likelier cause.
    return err instanceof DOMException && err.name === 'TimeoutError';
  }
}

// Turning a VPN off can leave the browser reporting no network while the internet still works, so a tailnet page checks for itself.
async function isDeviceOffline(): Promise<boolean> {
  if (navigator.onLine) return false;
  return !isTailnetHost(window.location.hostname) || !(await mayReachInternet());
}

/** Never rejects. Any answer from the app itself counts as reachable, an error status included. */
export async function probeServer(): Promise<ProbeResult> {
  try {
    const res = await fetch(PROBE_PATH, { cache: 'no-store', signal: AbortSignal.timeout(PROBE_TIMEOUT_MS) });
    return isGatewayStatus(res.status) ? { ok: false, reason: 'server-down' } : { ok: true };
  } catch {
    return { ok: false, reason: (await isDeviceOffline()) ? 'device-offline' : 'no-route' };
  }
}
