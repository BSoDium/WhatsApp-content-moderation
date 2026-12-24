const FALLBACK_TITLE = 'Curtain';
const FALLBACK_BODY = 'Open the app to see if WhatsApp is still being moderated.';
const ICON = '/icons/icon-192.png';
const BADGE = '/icons/badge-96.png';
// Shared by an outage and its recovery, so the second replaces the first.
const TAG = 'whatsapp-outage';

// TypeScript's DOM types leave `renotify` out, since not every browser has it.
type OutageNotificationOptions = NotificationOptions & { renotify: boolean };

function parse(payload: string | undefined): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(payload ?? '');
    return typeof parsed === 'object' && parsed !== null ? { ...parsed } : {};
  } catch (error: unknown) {
    console.warn('Could not read the push message', error);
    return {};
  }
}

/** Always gives something to show: browsers withdraw the permission of an app that receives a push and stays silent. */
export function outageNotification(payload: string | undefined): { title: string; options: OutageNotificationOptions } {
  const { title, body, urgent } = parse(payload);
  const readable = typeof title === 'string' && title !== '';
  const text = typeof body === 'string' ? body : undefined;
  return {
    title: readable ? title : FALLBACK_TITLE,
    options: { body: readable ? text : (text ?? FALLBACK_BODY), icon: ICON, badge: BADGE, tag: TAG, renotify: true, requireInteraction: urgent === true },
  };
}
