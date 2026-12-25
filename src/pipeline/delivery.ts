import { getNumberSetting } from '../store/settings.ts';

/**
 * How a message reached the app: as it was sent (`live`), late because
 * WhatsApp was disconnected (`missed`), so late that acting on it would make
 * no sense (`stale`), or as an echo of what this app itself sent (`echo`).
 */
export type Delivery = 'live' | 'missed' | 'stale' | 'echo';

/**
 * @param upsertType the `messages.upsert` event's own `type`
 * @param replayedAt when a held-back message was sent, null for any other
 *   (see src/whatsapp/replayed-messages.ts)
 */
export function resolveDelivery(upsertType: string, replayedAt: number | null, now = Date.now()): Delivery {
  if (replayedAt !== null) {
    const age = Math.max(0, now - replayedAt);
    return age < getNumberSetting('MISSED_MESSAGE_MAX_AGE_MS') ? 'missed' : 'stale';
  }
  return upsertType === 'notify' ? 'live' : 'echo';
}

export function isModeratable(delivery: Delivery): boolean {
  return delivery === 'live' || delivery === 'missed';
}
