import type { BinaryNode, WASocket } from '@whiskeysockets/baileys';

const SECOND_MS = 1000;

/**
 * Tells messages WhatsApp held back while this device was disconnected apart
 * from this socket's own sends. Baileys emits both as `append`, and only the
 * raw stanza says which is which: a held-back message carries `offline`, and
 * a message this socket sent never arrives as a stanza at all.
 *
 * Returns a lookup from message id to the time WhatsApp's server recorded for
 * a held-back message, or null for any other message.
 */
export function trackReplayedMessages(sock: Pick<WASocket, 'ws'>): (messageId: string | null | undefined) => number | null {
  const sentAtById = new Map<string, number>();

  sock.ws.on('CB:message', ({ attrs }: BinaryNode) => {
    const sentAt = Number(attrs.t) * SECOND_MS;
    if (attrs.offline && attrs.id && Number.isFinite(sentAt)) sentAtById.set(attrs.id, sentAt);
  });

  return (messageId) => (messageId ? (sentAtById.get(messageId) ?? null) : null);
}
