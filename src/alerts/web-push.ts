import { generateRequestDetails } from 'web-push';
import type { RequestDetails, VapidKeys } from 'web-push';
import { createLogger } from '../cli/logger.ts';
import { deletePushSubscription } from '../store/push-subscriptions.ts';
import type { PushSubscription } from '../store/push-subscriptions.ts';
import type { AlertNotice } from './ntfy.ts';
import { describeRequestError } from './request-error.ts';
import { getVapidKeys } from './vapid-keys.ts';

const VAPID_SUBJECT = 'https://github.com/BSoDium/WhatsApp-curtain';
const DAYS_PER_WEEK = 7;
const TTL_SECONDS = DAYS_PER_WEEK * 24 * 60 * 60;
const SEND_TIMEOUT_MS = 10_000;
// A newer notice replaces an undelivered older one, so a phone that was offline gets only the latest state.
const TOPIC = 'whatsapp-outage';
const NOT_FOUND = 404;
const GONE = 410;

const logger = createLogger('web-push');

export type WebPushResult = { ok: true } | { ok: false; gone: boolean; error: string };

/** The part of an endpoint that is safe to log: the push service's hostname. */
export function pushServiceOf({ endpoint }: PushSubscription): string | null {
  return URL.canParse(endpoint) ? new URL(endpoint).hostname : null;
}

function buildRequest(subscription: PushSubscription, { title, body, urgent }: AlertNotice, vapidKeys: VapidKeys): RequestDetails {
  return generateRequestDetails(subscription, JSON.stringify({ title, body, urgent }), {
    vapidDetails: { subject: VAPID_SUBJECT, ...vapidKeys },
    TTL: TTL_SECONDS,
    topic: TOPIC,
    urgency: urgent ? 'high' : 'normal',
  });
}

function forgetSubscription(subscription: PushSubscription): void {
  const service = pushServiceOf(subscription);
  try {
    if (deletePushSubscription(subscription.endpoint)) logger.info({ service }, 'removed a device whose push subscription has ended');
  } catch (err) {
    logger.error({ service, error: err instanceof Error ? err.message : String(err) }, 'could not remove an ended push subscription');
  }
}

/**
 * Sends a notice to one device. Never throws. A subscription the push service
 * no longer knows is deleted and reported as `gone`. Neither errors nor logs
 * contain the endpoint, because anyone who has it can address the device.
 */
export async function sendWebPush(subscription: PushSubscription, notice: AlertNotice, request: typeof fetch = fetch): Promise<WebPushResult> {
  const vapid = getVapidKeys();
  if (!vapid.ok) return { ok: false, gone: false, error: vapid.error };

  let details: RequestDetails;
  try {
    details = buildRequest(subscription, notice, vapid.keys);
  } catch (err) {
    return { ok: false, gone: false, error: `could not encrypt the notification: ${err instanceof Error ? err.message : String(err)}` };
  }

  try {
    const headers = new Headers(details.headers);
    headers.delete('Content-Length');
    const res = await request(details.endpoint, {
      method: details.method,
      headers,
      body: details.body && new Uint8Array(details.body),
      redirect: 'manual',
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    await res.body?.cancel();
    if (res.ok) return { ok: true };
    const gone = res.status === NOT_FOUND || res.status === GONE;
    if (gone) forgetSubscription(subscription);
    return { ok: false, gone, error: `the push service answered ${res.status}` };
  } catch (err) {
    return { ok: false, gone: false, error: describeRequestError(err) };
  }
}
