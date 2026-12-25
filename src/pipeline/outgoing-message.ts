import { logMessage } from '../store/audit-log.ts';
import { isModeratable } from './delivery.ts';
import type { Delivery } from './delivery.ts';
import { extractMessageText, extractMessageTimestamp } from './message-text.ts';
import type { WAMessage } from '@whiskeysockets/baileys';

export const OUTGOING_ACTION = 'outgoing';

interface OutgoingMessage {
  text: string;
  timestamp: number;
}

/**
 * Extracts a text message the user sent to a contact from their own phone,
 * or null if it isn't one. This socket's own sends (the bot's warning
 * replies) come back as an 'echo' delivery, so the same guard as
 * extractIncomingMessage keeps automated warnings from being recorded as the
 * user's words.
 */
export function extractOutgoingMessage(msg: WAMessage, delivery: Delivery = 'live'): OutgoingMessage | null {
  if (!isModeratable(delivery) || !msg.key.fromMe) return null;

  const text = extractMessageText(msg.message);
  if (!text) return null;

  return { text, timestamp: extractMessageTimestamp(msg.messageTimestamp) };
}

/**
 * Logs the user's own message to the audit log so it appears as `Me:` in the
 * classifier's history. Never classified or acted on.
 */
export function recordOutgoingMessage(contactId: string, { text, timestamp }: OutgoingMessage, chatId = contactId): void {
  logMessage({
    contactId,
    chatId,
    direction: 'me',
    message: text,
    classification: { ok: true, flagged: false, category: 'outgoing', reason: 'sent by the user' },
    action: OUTGOING_ACTION,
    createdAt: timestamp,
  });
}
