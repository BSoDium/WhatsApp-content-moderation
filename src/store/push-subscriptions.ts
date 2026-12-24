import { eq } from 'drizzle-orm';
import { getOrm } from './db.ts';
import { excluded } from './excluded.ts';
import { pushSubscriptions } from './schema.ts';

/** The shape of a browser's `PushSubscription.toJSON()`. */
export interface PushSubscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export function listPushSubscriptions(): PushSubscription[] {
  const rows = getOrm().select().from(pushSubscriptions).orderBy(pushSubscriptions.created_at).all();
  return rows.map(({ endpoint, p256dh, auth }) => ({ endpoint, keys: { p256dh, auth } }));
}

export function savePushSubscription({ endpoint, keys: { p256dh, auth } }: PushSubscription): void {
  getOrm()
    .insert(pushSubscriptions)
    .values({ endpoint, p256dh, auth, created_at: Date.now() })
    .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: { p256dh: excluded(pushSubscriptions.p256dh), auth: excluded(pushSubscriptions.auth) } })
    .run();
}

/** Returns whether the subscription was stored. */
export function deletePushSubscription(endpoint: string): boolean {
  const { changes } = getOrm().delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, endpoint)).run();
  return Number(changes) > 0;
}
