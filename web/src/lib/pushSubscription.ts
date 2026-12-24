import { apiFetch } from './api';
import { decodeServerKey, usesServerKey } from './applicationServerKey';

function post(path: string, body: object, signal?: AbortSignal): Promise<unknown> {
  return apiFetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
}

/** The browser's subscription for the server's current key. One made with another key is replaced, since the server could no longer send to it. */
export async function subscribeToPush(pushManager: PushManager, signal?: AbortSignal): Promise<PushSubscription> {
  const { publicKey } = await apiFetch<{ publicKey: string }>('/api/push/key', { signal });
  const applicationServerKey = decodeServerKey(publicKey);
  const existing = await pushManager.getSubscription();
  if (existing && usesServerKey(existing, applicationServerKey)) return existing;
  signal?.throwIfAborted();
  await existing?.unsubscribe();
  return pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
}

export async function saveSubscription(subscription: PushSubscription, { confirm, signal }: { confirm: boolean; signal?: AbortSignal }): Promise<void> {
  const { endpoint, keys } = subscription.toJSON();
  await post('/api/push/subscribe', { subscription: { endpoint, keys }, confirm }, signal);
}

export async function forgetSubscription(endpoint: string): Promise<void> {
  await post('/api/push/unsubscribe', { endpoint });
}
