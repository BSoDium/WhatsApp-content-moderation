import { forgetSubscription, saveSubscription, subscribeToPush } from '../lib/pushSubscription';

/** Never rejects: nobody is there to see it, and the app sends its subscription again when it is next opened. */
export async function renewSubscription(pushManager: PushManager, oldEndpoint: string | undefined): Promise<void> {
  let endpoint: string | undefined;
  try {
    const subscription = await subscribeToPush(pushManager);
    endpoint = subscription.endpoint;
    await saveSubscription(subscription, { confirm: false });
  } catch (error: unknown) {
    console.warn('Could not renew the push subscription', error);
  }
  if (!oldEndpoint || oldEndpoint === endpoint) return;
  try {
    await forgetSubscription(oldEndpoint);
  } catch (error: unknown) {
    console.warn('Could not remove the old push subscription', error);
  }
}
