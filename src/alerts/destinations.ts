import { listPushSubscriptions } from '../store/push-subscriptions.ts';
import { hasAlertUrl, sendAlert } from './ntfy.ts';
import type { AlertNotice, SendResult } from './ntfy.ts';
import { pushServiceOf, sendWebPush } from './web-push.ts';
import type { WebPushResult } from './web-push.ts';

export interface Destination {
  id: string;
  // Safe to log, unlike the id: a push endpoint is a secret.
  label: string;
  send: (notice: AlertNotice) => Promise<SendResult | WebPushResult>;
}

const NTFY_ID = 'ntfy';

/** Everywhere an alert goes: the ntfy topic if one is set, and every subscribed device. Throws if the devices can't be read. */
export function listDestinations(): Destination[] {
  const devices = listPushSubscriptions().map((subscription) => ({
    id: subscription.endpoint,
    label: pushServiceOf(subscription) ?? 'unknown push service',
    send: (notice: AlertNotice) => sendWebPush(subscription, notice),
  }));
  return hasAlertUrl() ? [{ id: NTFY_ID, label: NTFY_ID, send: sendAlert }, ...devices] : devices;
}
