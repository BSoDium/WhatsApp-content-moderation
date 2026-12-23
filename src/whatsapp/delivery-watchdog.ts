import type { BinaryNode, WASocket } from '@whiskeysockets/baileys';

const MIN_UNDELIVERED = 3;
const STALLED_AFTER_MS = 5 * 60 * 1000;
const UNREADABLE_BY_DESIGN_ENC_TYPE = 'msmsg';

interface DeliveryWatchdogOptions {
  minUndelivered?: number;
  stalledAfterMs?: number;
  now?: () => number;
}

function childTags(node: BinaryNode): BinaryNode[] {
  return Array.isArray(node.content) ? node.content : [];
}

// Baileys never turns these into a readable message: bot replies, and view-once media withheld from linked devices.
function isExpectedToBeReadable(node: BinaryNode): boolean {
  return !childTags(node).some(({ tag, attrs }) => tag === 'unavailable' || (tag === 'enc' && attrs.type === UNREADABLE_BY_DESIGN_ENC_TYPE));
}

/**
 * Detects a socket that looks connected but no longer hands messages over.
 * Baileys' keep-alive only proves the link is up; it decrypts and delivers
 * messages one at a time, so a single hung or persistently failing decryption
 * leaves the status on "open" while nothing reaches moderation. This compares
 * the raw stanzas WhatsApp sends with the readable messages Baileys emits, so
 * a quiet account never counts as stalled.
 */
export function createDeliveryWatchdog({ minUndelivered = MIN_UNDELIVERED, stalledAfterMs = STALLED_AFTER_MS, now = Date.now }: DeliveryWatchdogOptions = {}) {
  let undelivered = 0;
  let firstUndeliveredAt: number | null = null;

  function reset(): void {
    undelivered = 0;
    firstUndeliveredAt = null;
  }

  return {
    attach(sock: Pick<WASocket, 'ws' | 'ev'>): void {
      reset();
      sock.ws.on('CB:message', (node: BinaryNode) => {
        if (!isExpectedToBeReadable(node)) return;
        undelivered += 1;
        firstUndeliveredAt ??= now();
      });
      sock.ev.on('messages.upsert', ({ messages }) => {
        if (messages.some(({ message }) => message)) reset();
      });
    },
    stalledSince(): number | null {
      if (firstUndeliveredAt === null || undelivered < minUndelivered) return null;
      return now() - firstUndeliveredAt >= stalledAfterMs ? firstUndeliveredAt : null;
    },
  };
}
