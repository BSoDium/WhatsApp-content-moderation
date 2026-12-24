import { forgetSubscription, saveSubscription, subscribeToPush } from './pushSubscription';
import { isAppleMobile, pushStatus, type PushStatus } from './pushStatus';
import { isPushWanted, setPushWanted } from './pushWanted';
import { activeRegistration, currentRegistration } from './registerServiceWorker';

const STANDALONE_QUERY = '(display-mode: standalone)';

let syncing: Promise<void> = Promise.resolve();
let syncAbort = new AbortController();

// A sync still waiting for the server would otherwise undo what the user just chose.
async function stopSync(): Promise<void> {
  syncAbort.abort();
  await syncing;
}

export async function readPushStatus(): Promise<PushStatus> {
  const registration = await currentRegistration();
  const pushOffered = 'PushManager' in window && 'Notification' in window;
  return pushStatus({
    secureContext: window.isSecureContext,
    serviceWorkerOffered: 'serviceWorker' in navigator,
    registered: registration !== undefined,
    pushOffered,
    appleMobile: isAppleMobile(navigator.userAgent, navigator.maxTouchPoints),
    installed: window.matchMedia(STANDALONE_QUERY).matches,
    permission: pushOffered ? Notification.permission : 'default',
    subscribed: pushOffered && Boolean(await registration?.pushManager.getSubscription()),
  });
}

export async function enablePush(): Promise<void> {
  await stopSync();
  const { pushManager } = await activeRegistration();
  const subscription = await subscribeToPush(pushManager);
  try {
    await saveSubscription(subscription, { confirm: true });
  } catch (error: unknown) {
    await subscription.unsubscribe().catch((err: unknown) => console.warn('Could not undo the push subscription', err));
    throw error;
  }
  setPushWanted(true);
}

export async function disablePush(): Promise<void> {
  await stopSync();
  const registration = await currentRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (subscription) {
    await forgetSubscription(subscription.endpoint);
    await subscription.unsubscribe();
  }
  setPushWanted(false);
}

async function resendSubscription(signal: AbortSignal): Promise<void> {
  try {
    const status = await readPushStatus();
    const lost = status === 'off' && isPushWanted() && Notification.permission === 'granted';
    if (status !== 'on' && !lost) return;
    const { pushManager } = await activeRegistration();
    await saveSubscription(await subscribeToPush(pushManager, signal), { confirm: false, signal });
  } catch (error: unknown) {
    if (signal.aborted) return;
    console.warn('Could not renew the push subscription', error);
  }
}

/** Tells the server about this device's subscription again, in case its database was reset since, and replaces one the browser has dropped. */
export function startPushSync(): void {
  syncAbort = new AbortController();
  syncing = resendSubscription(syncAbort.signal);
}

export function pushSyncSettled(): Promise<void> {
  return syncing;
}
