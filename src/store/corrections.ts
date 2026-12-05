import { and, asc, count, eq, gt, inArray } from 'drizzle-orm';
import { createLogger } from '../cli/logger.ts';
import { getOrm } from './db.ts';
import { emitControlEvent } from './events.ts';
import { auditLog, corrections } from './schema.ts';
import { getStrikeCount, getStrikeResetAt, removeStrike } from './strikes.ts';
import type { AuditLogRecord, CorrectionKind, CorrectionRecord } from '../types.ts';

const logger = createLogger('corrections');

export type CorrectionResult =
  | { ok: true; correction: CorrectionRecord }
  | { ok: false; reason: 'not-found' | 'already-marked' | 'ineligible'; error: string };

const FLAGGED_ACTIONS = ['delete+warn', 'delete', 'warn_failed', 'shadow'];
const UNFLAGGED_ACTIONS = ['none', 'shadow'];
const STRIKE_RECORDED_ACTION = 'delete+warn';

const WARNING_SENT_ACTION = 'warning_sent';

// The pipeline records the strike, then logs the warning, right after the opener; that warning row is the only record of when the strike landed.
function strikeRecordedAt(opener: AuditLogRecord): number | null {
  const warning = getOrm()
    .select({ created_at: auditLog.created_at })
    .from(auditLog)
    .where(and(eq(auditLog.contact_id, opener.contact_id), eq(auditLog.action, WARNING_SENT_ACTION), gt(auditLog.id, opener.id)))
    .orderBy(asc(auditLog.id))
    .limit(1)
    .get();
  return warning?.created_at ?? null;
}

function strikesRecordedSince(opener: AuditLogRecord): number {
  const orm = getOrm();
  const recorded = orm
    .select({ n: count() })
    .from(auditLog)
    .where(and(eq(auditLog.contact_id, opener.contact_id), eq(auditLog.action, STRIKE_RECORDED_ACTION), gt(auditLog.id, opener.id)))
    .get()?.n ?? 0;
  const reverted = orm
    .select({ n: count() })
    .from(corrections)
    .where(and(eq(corrections.contact_id, opener.contact_id), eq(corrections.strike_reverted, 1), gt(corrections.audit_log_id, opener.id)))
    .get()?.n ?? 0;
  return recorded - reverted;
}

// Decay forgives the oldest strike first, so the opener's strike is still counted only while the count exceeds the strikes earned after it, and only if no manual reset has wiped it since it was recorded.
function strikeStillCounts(opener: AuditLogRecord): boolean {
  const recordedAt = strikeRecordedAt(opener);
  if (recordedAt === null) return false;
  const resetAt = getStrikeResetAt(opener.contact_id);
  if (resetAt !== null && resetAt >= recordedAt) return false;
  return getStrikeCount(opener.contact_id) > strikesRecordedSince(opener);
}

/**
 * Records that the classifier got a logged message wrong and undoes what can
 * be undone. A false positive on the message that opened a strike gives that
 * strike back, unless decay or a manual reset has already taken it away; the
 * deleted message itself can't be restored, since "delete
 * for me" removes it from this device only and WhatsApp offers no way to
 * bring it back. A false negative is recorded without acting: warning a
 * contact retroactively would be a new moderation action, not an undo.
 *
 * One correction per audit row; a second attempt is refused so a strike can
 * never be handed back twice. The audit row itself is left as it was, so the
 * log keeps showing what the classifier decided at the time.
 */
export function markCorrection(auditLogId: number, kind: CorrectionKind, note?: string): CorrectionResult {
  const orm = getOrm();
  const row = orm.select().from(auditLog).where(eq(auditLog.id, auditLogId)).get();
  if (!row) return { ok: false, reason: 'not-found', error: 'audit log entry not found' };
  if (orm.select({ id: corrections.id }).from(corrections).where(eq(corrections.audit_log_id, auditLogId)).get()) {
    return { ok: false, reason: 'already-marked', error: 'this message is already marked' };
  }

  const eligible =
    row.direction === 'them' &&
    row.classification_ok === 1 &&
    (kind === 'false_positive' ? row.flagged === 1 && FLAGGED_ACTIONS.includes(row.action) : row.flagged === 0 && UNFLAGGED_ACTIONS.includes(row.action));
  if (!eligible) {
    const expected = kind === 'false_positive' ? 'a message the classifier flagged' : 'a message the classifier let through';
    return { ok: false, reason: 'ineligible', error: `${kind === 'false_positive' ? 'a false positive' : 'a false negative'} must be ${expected}` };
  }

  const strikeReverted = kind === 'false_positive' && row.action === STRIKE_RECORDED_ACTION && strikeStillCounts(row);
  if (strikeReverted) removeStrike(row.contact_id);

  const correction = orm
    .insert(corrections)
    .values({ audit_log_id: auditLogId, contact_id: row.contact_id, kind, note: note || null, strike_reverted: Number(strikeReverted), created_at: Date.now() })
    .returning()
    .get();
  logger.info({ contactId: row.contact_id, auditLogId, kind, strikeReverted }, 'classifier mistake recorded');
  emitControlEvent('audit-log');
  return { ok: true, correction };
}

export function getCorrectionsByAuditLogId(auditLogIds: number[]): Map<number, CorrectionRecord> {
  if (auditLogIds.length === 0) return new Map();
  const rows = getOrm().select().from(corrections).where(inArray(corrections.audit_log_id, auditLogIds)).all();
  return new Map(rows.map((row) => [row.audit_log_id, row]));
}
