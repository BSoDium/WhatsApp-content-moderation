import { createLogger } from '../cli/logger.ts';
import { getCorrectionsByAuditLogId } from '../store/corrections.ts';
import type { CorrectionResult } from '../store/corrections.ts';
import { findIncidentByWarning } from '../store/incidents.ts';
import type { CorrectionKind } from '../types.ts';
import type { WAMessageKey, proto } from '@whiskeysockets/baileys';

const logger = createLogger('warning-reaction');

// Any skin tone counts: WhatsApp appends a modifier to the base emoji.
const THUMBS_DOWN = '👎';

interface WarningReactionEvent {
  key: WAMessageKey;
  reaction: proto.IReaction;
}

type GiveFeedback = (auditLogId: number, kind: CorrectionKind) => Promise<CorrectionResult>;

/**
 * Returns the id of the message reacted to when the event is the account
 * owner putting a thumbs-down on one of their own messages, else null. The
 * contact can never trigger this: their reactions carry fromMe false. A
 * removed reaction (empty text) is ignored, so nothing is redone from the
 * phone.
 */
export function ownThumbsDownTarget({ key, reaction }: WarningReactionEvent): string | null {
  if (!key.fromMe || !reaction.key?.fromMe) return null;
  if (!reaction.text?.startsWith(THUMBS_DOWN)) return null;
  return key.id ?? null;
}

/**
 * Marks every message a warning covered as a false positive, which undoes the
 * whole incident. Returns how many were marked by this call: 0 when the
 * message is not a warning this app sent to that contact, or was already
 * undone.
 */
export async function undoWarning(contactId: string, warningWaMessageId: string, giveFeedback: GiveFeedback): Promise<number> {
  const incident = findIncidentByWarning(contactId, warningWaMessageId);
  if (!incident) return 0;

  const corrections = getCorrectionsByAuditLogId(incident.removed.map((row) => row.id));
  const unmarked = incident.removed.filter((row) => corrections.get(row.id)?.kind !== 'false_positive');
  let marked = 0;
  for (const { id } of unmarked) {
    const result = await giveFeedback(id, 'false_positive');
    if (result.ok) marked++;
    else logger.warn({ contactId, auditLogId: id, error: result.error }, 'thumbs-down on a warning could not be recorded');
  }
  logger.info({ contactId, marked }, 'thumbs-down on a warning');
  return marked;
}
