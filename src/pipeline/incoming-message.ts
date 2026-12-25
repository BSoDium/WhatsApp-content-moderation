/**
 * Extracts the buffer-ready shape of one incoming Baileys message, or null
 * if it should be skipped: too old or our own echo, sent by us (unless
 * allowSelf), or without text content. Whether the sender is actually a
 * monitored contact is checked by the caller (index.ts, against the
 * monitored-contacts roster — issue #32) before this is even called, so
 * this function is a pure structural filter, not a roster check. Media
 * messages are skipped rather than passed through with a placeholder, since
 * they're out of scope for now (see docs/decisions.md "Media messages are
 * out of scope for now") — unlike src/prototype/test-delete-for-me.ts,
 * which deletes unconditionally and doesn't need to classify anything.
 *
 * `delivery` is the actual anti-feedback-loop guard, not
 * `fromMe`/`allowSelf`: our own sendWarning replies come back as 'echo', so
 * they're filtered here regardless of allowSelf. `fromMe` alone can't tell a
 * human's self-sent test message apart from the bot's own warning reply —
 * both are `fromMe: true` — so allowSelf must not be treated as safe
 * without this check.
 *
 * @param {object} msg - one entry from a Baileys `messages.upsert` event
 * @param {boolean} [allowSelf] - also accept messages sent from our own account
 * @param {string} [delivery] - how the message got here, from resolveDelivery
 * @returns {{ text: string, key: object, timestamp: number, missed?: true } | null}
 */
export function extractIncomingMessage(
  msg: WAMessage,
  allowSelf = false,
  delivery: Delivery = 'live',
): IncomingMessage | null {
  if (!isModeratable(delivery)) return null;
  if (!msg.message) return null;
  if (msg.key.fromMe && !allowSelf) return null;

  const text = extractMessageText(msg.message);
  if (!text) return null;

  const incoming: IncomingMessage = { text, key: msg.key, timestamp: extractMessageTimestamp(msg.messageTimestamp) };
  return delivery === 'missed' ? { ...incoming, missed: true } : incoming;
}
import { isModeratable } from './delivery.ts';
import type { Delivery } from './delivery.ts';
import { extractMessageText, extractMessageTimestamp } from './message-text.ts';
import type { WAMessage } from '@whiskeysockets/baileys';
import type { IncomingMessage } from '../types.ts';
