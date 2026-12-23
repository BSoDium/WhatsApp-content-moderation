import { createLogger } from '../cli/logger.ts';
import { onControlEvent } from '../store/events.ts';
import { getRawSetting } from '../store/settings.ts';
import { ALERT_URL_KEY, sendAlert } from './ntfy.ts';

const logger = createLogger('alerts');

/**
 * Sends a test notification each time the ntfy URL is changed, so a typo
 * shows up while setting it rather than during an outage.
 *
 * @returns {() => void} unsubscribe
 */
export function sendTestNoticeOnUrlChange(send: typeof sendAlert = sendAlert): () => void {
  let known = getRawSetting(ALERT_URL_KEY);
  return onControlEvent((topic) => {
    if (topic !== 'settings') return;
    const url = getRawSetting(ALERT_URL_KEY);
    if (url === known) return;
    known = url;
    if (!url.trim()) return;
    void send({ title: 'Disconnection alerts are on', body: 'You will be told here when WhatsApp stops being moderated.', urgent: false }).then((result) => {
      if (result.ok) logger.info('test notification sent');
      else logger.warn({ error: result.error }, 'could not send the test notification');
    });
  });
}
