import { ECDH } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { isBase64UrlOfBytes } from '../alerts/base64url.ts';
import type { AlertNotice } from '../alerts/ntfy.ts';
import { getVapidKeys, PUBLIC_KEY_BYTES } from '../alerts/vapid-keys.ts';
import { pushServiceOf, sendWebPush } from '../alerts/web-push.ts';
import { createLogger } from '../cli/logger.ts';
import { deletePushSubscription, savePushSubscription } from '../store/push-subscriptions.ts';
import type { PushSubscription } from '../store/push-subscriptions.ts';
import { readValidatedJsonBody, requireJsonContentType, sendJson } from './http-json.ts';

const MAX_ENDPOINT_LENGTH = 2048;
const AUTH_SECRET_BYTES = 16;
const CURVE = 'prime256v1';
const BAD_GATEWAY = 502;

const CONFIRMATION: AlertNotice = {
  title: 'Disconnection alerts are on',
  body: 'This device will be told when WhatsApp stops being moderated.',
  urgent: false,
};
const CONFIRMATION_FAILED = "The test notification could not be sent, so alerts were not turned on for this device. Check the server's internet connection and try again.";
const KEYS_UNAVAILABLE = 'Notifications are not available, because the server could not load its push keys. Check the server logs.';

const logger = createLogger('push-routes');

function isEndpoint(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > MAX_ENDPOINT_LENGTH || !URL.canParse(value)) return false;
  const { protocol, username, password } = new URL(value);
  return protocol === 'https:' && !username && !password;
}

function isPublicKey(value: unknown): value is string {
  if (!isBase64UrlOfBytes(value, PUBLIC_KEY_BYTES)) return false;
  try {
    ECDH.convertKey(value, CURVE, 'base64url');
    return true;
  } catch {
    return false;
  }
}

function parseSubscription(value: unknown): PushSubscription | undefined {
  const { endpoint, keys } = (value ?? {}) as { endpoint?: unknown; keys?: unknown };
  const { p256dh, auth } = (keys ?? {}) as { p256dh?: unknown; auth?: unknown };
  if (!isEndpoint(endpoint) || !isPublicKey(p256dh) || !isBase64UrlOfBytes(auth, AUTH_SECRET_BYTES)) return undefined;
  return { endpoint, keys: { p256dh, auth } };
}

function sendPublicKey(res: ServerResponse): void {
  const vapid = getVapidKeys();
  if (vapid.ok) sendJson(res, 200, { publicKey: vapid.keys.publicKey });
  else sendJson(res, 500, { error: KEYS_UNAVAILABLE });
}

async function subscribe(res: ServerResponse, body: unknown, send: typeof sendWebPush): Promise<void> {
  const { subscription: rawSubscription, confirm } = (body ?? {}) as { subscription?: unknown; confirm?: unknown };
  const subscription = parseSubscription(rawSubscription);
  if (!subscription) {
    sendJson(res, 400, { error: 'subscription must have an https endpoint and valid p256dh and auth keys' });
    return;
  }
  if (typeof confirm !== 'boolean') {
    sendJson(res, 400, { error: 'confirm must be a boolean' });
    return;
  }
  if (confirm) {
    const result = await send(subscription, CONFIRMATION);
    if (!result.ok) {
      logger.warn({ service: pushServiceOf(subscription), error: result.error }, 'could not send the confirmation push notification');
      sendJson(res, BAD_GATEWAY, { error: CONFIRMATION_FAILED });
      return;
    }
  }
  savePushSubscription(subscription);
  sendJson(res, 200, { subscribed: true });
}

function unsubscribe(res: ServerResponse, body: unknown): void {
  const { endpoint } = (body ?? {}) as { endpoint?: unknown };
  if (!isEndpoint(endpoint)) {
    sendJson(res, 400, { error: 'endpoint must be an https URL' });
    return;
  }
  deletePushSubscription(endpoint);
  sendJson(res, 200, { subscribed: false });
}

/** Serves `/api/push/*`. Returns false for a path or method it doesn't handle. */
export async function handlePushRoute(req: IncomingMessage, res: ServerResponse, segments: string[], send: typeof sendWebPush = sendWebPush): Promise<boolean> {
  if (segments.length !== 2) return false;
  const action = segments[1];

  if (req.method === 'GET' && action === 'key') {
    sendPublicKey(res);
    return true;
  }

  if (req.method !== 'POST' || (action !== 'subscribe' && action !== 'unsubscribe')) return false;
  if (!requireJsonContentType(req, res)) return true;
  const body = await readValidatedJsonBody(req, res);
  if (body === undefined) return true;
  if (action === 'subscribe') await subscribe(res, body, send);
  else unsubscribe(res, body);
  return true;
}
