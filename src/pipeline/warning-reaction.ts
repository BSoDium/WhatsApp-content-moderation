import { createLogger } from '../cli/logger.ts';
import { findWarnedOpener } from '../store/audit-log.ts';
import { markCorrection } from '../store/corrections.ts';
import type { CorrectionResult } from '../store/corrections.ts';
import type { WAMessageKey, proto } from '@whiskeysockets/baileys';

const logger = createLogger('warning-reaction');

// Any skin tone counts: WhatsApp appends a modifier to the base emoji.
const THUMBS_DOWN = '👎';
const REACTION_NOTE = 'marked from WhatsApp with a thumbs-down on the warning';

export interface WarningReactionEvent {
  key: WAMessageKey;
  reaction: proto.IReaction;
}

/**
 * Returns the id of the message reacted to when the event is the account
 * owner putting a thumbs-down on one of their own messages, else null. The
 * contact can never trigger this: their reactions carry fromMe false. A
 * removed reaction (empty text) is ignored, so a correction is never undone
 * from the phone.
 */
export function ownThumbsDownTarget({ key, reaction }: WarningReactionEvent): string | null {
  if (!key.fromMe || !reaction.key?.fromMe) return null;
  if (!reaction.text?.startsWith(THUMBS_DOWN)) return null;
  return key.id ?? null;
}

/**
 * Marks the strike-opening message behind a warning as a false positive,
 * the same correction the activity panel records (so the strike is given
 * back when it still counts). Resolves to null when the reacted message is
 * not a warning this app sent to that contact.
 */
export function markWarningFalsePositive(contactId: string, warningWaMessageId: string): CorrectionResult | null {
  const opener = findWarnedOpener(contactId, warningWaMessageId);
  if (!opener) return null;

  const result = markCorrection(opener.id, 'false_positive', REACTION_NOTE);
  if (result.ok) logger.info({ contactId, auditLogId: opener.id, strikeReverted: Boolean(result.correction.strike_reverted) }, 'warning marked as a false positive from WhatsApp');
  else logger.warn({ contactId, auditLogId: opener.id, reason: result.reason, error: result.error }, 'thumbs-down on a warning could not be recorded');
  return result;
}
