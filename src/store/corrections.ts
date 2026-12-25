import { and, count, desc, eq, gt, gte, inArray, or } from 'drizzle-orm';
import { createLogger } from '../cli/logger.ts';
import { atomically } from './atomically.ts';
import { getOrm } from './db.ts';
import { setLoggedAction } from './audit-log.ts';
import { emitControlEvent } from './events.ts';
import { findIncident, listStandingStrikeTimes, WARNING_WITHDRAWN_ACTION } from './incidents.ts';
import type { Incident } from './incidents.ts';
import { auditLog, corrections } from './schema.ts';
import { getStrikeCount, getStrikeResetAt, recountStrikes } from './strikes.ts';
import type { AuditLogRecord, CorrectionKind, CorrectionRecord } from '../types.ts';

const logger = createLogger('corrections');

type Refusal = { ok: false; reason: 'not-found' | 'already-marked' | 'ineligible'; error: string };
export type CorrectionResult = { ok: true; correction: CorrectionRecord; entry: AuditLogRecord; incident: Incident | null } | Refusal;
export type RemovalResult = { ok: true } | Refusal;

type UndoSteps = Pick<CorrectionRecord, 'message_restored' | 'warning_withdrawn' | 'contact_unblocked'>;

const STRIKE_RECORDED_ACTION = 'delete+warn';
const REMOVED_ACTIONS = [STRIKE_RECORDED_ACTION, 'delete', 'warn_failed'];
const FLAGGED_ACTIONS = [...REMOVED_ACTIONS, 'delete_failed', 'shadow'];
const UNFLAGGED_ACTIONS = ['none', 'shadow'];
const FLAGGED_KINDS: CorrectionKind[] = ['false_positive', 'confirmed_flag'];
const UNFLAGGED_KINDS: CorrectionKind[] = ['false_negative', 'confirmed_pass'];
const NOTHING_UNDONE = { strike_reverted: 0, warning_withdrawn: null, contact_unblocked: null };

const NOT_FOUND: Refusal = { ok: false, reason: 'not-found', error: 'audit log entry not found' };
const ALREADY_UNDONE: Refusal = { ok: false, reason: 'already-marked', error: 'this message was already restored' };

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

// Decay forgives the oldest strike first, so the incident's strike is still counted only while the count exceeds the strikes earned after it, and only if no manual reset has wiped it since. The warning is logged right after the strike is recorded, so it dates it.
function strikeStillCounts({ opener, warning }: Incident): boolean {
  const resetAt = getStrikeResetAt(opener.contact_id);
  if (resetAt !== null && resetAt >= warning.created_at) return false;
  return getStrikeCount(opener.contact_id) > strikesRecordedSince(opener);
}

function giveStrikeBack(incident: Incident): boolean {
  const { contact_id } = incident.opener;
  const count = getStrikeCount(contact_id);
  const standing = listStandingStrikeTimes(contact_id, getStrikeResetAt(contact_id) ?? 0);
  return recountStrikes(contact_id, standing, strikeStillCounts(incident) ? count - 1 : count) < count;
}

// Withdrawing the warning also ends the cooldown it opened, or the next real violation would be removed without a strike.
function undoIncident(incident: Incident): Pick<CorrectionRecord, 'strike_reverted' | 'warning_withdrawn' | 'contact_unblocked'> {
  setLoggedAction(incident.warning.id, WARNING_WITHDRAWN_ACTION);
  return {
    strike_reverted: Number(giveStrikeBack(incident)),
    warning_withdrawn: incident.warning.wa_message_id ? 'pending' : null,
    contact_unblocked: 'pending',
  };
}

function eligibleKinds(row: AuditLogRecord): CorrectionKind[] {
  if (row.direction !== 'them' || row.classification_ok !== 1) return [];
  if (row.flagged === 1 && FLAGGED_ACTIONS.includes(row.action)) return FLAGGED_KINDS;
  if (row.flagged === 0 && UNFLAGGED_ACTIONS.includes(row.action)) return UNFLAGGED_KINDS;
  return [];
}

export function findCorrection(auditLogId: number): CorrectionRecord | undefined {
  return getOrm().select().from(corrections).where(eq(corrections.audit_log_id, auditLogId)).get();
}

function findEntry(auditLogId: number): AuditLogRecord | undefined {
  return getOrm().select().from(auditLog).where(eq(auditLog.id, auditLogId)).get();
}

/** Whether this feedback has undone a removal, which makes it permanent. */
export function isUndone(entry: AuditLogRecord, correction: CorrectionRecord | undefined): boolean {
  return correction?.kind === 'false_positive' && REMOVED_ACTIONS.includes(entry.action);
}

/** How many other messages covered by the same warning are not marked as mistakes, and so keep its strike in place. */
export function countKeepingStrike(incident: Incident, exceptId: number): number {
  const others = incident.removed.map((row) => row.id).filter((id) => id !== exceptId);
  const marked = [...getCorrectionsByAuditLogId(others).values()].filter((correction) => correction.kind === 'false_positive');
  return others.length - marked.length;
}

/**
 * Records what the operator thinks of a verdict, and undoes what this
 * database holds when it was a wrong removal. Once every message a warning
 * covered is marked a false positive, its strike is given back, unless decay
 * or a manual reset already took it, and the warning stops counting. What
 * WhatsApp itself has to undo is left 'pending' for src/override/feedback.ts.
 *
 * A false negative is recorded without acting: warning a contact
 * retroactively would be a new moderation action, not an undo.
 *
 * One correction per audit row. It can be replaced until it has undone
 * something, so a strike can never be handed back twice.
 */
export function markCorrection(auditLogId: number, kind: CorrectionKind, note?: string): CorrectionResult {
  const result = atomically(() => recordCorrection(auditLogId, kind, note));
  if (result.ok) logger.info({ contactId: result.entry.contact_id, auditLogId, kind, strikeReverted: result.correction.strike_reverted === 1 }, 'feedback on a verdict recorded');
  return result;
}

function recordCorrection(auditLogId: number, kind: CorrectionKind, note?: string): CorrectionResult {
  const entry = findEntry(auditLogId);
  if (!entry) return NOT_FOUND;
  if (isUndone(entry, findCorrection(auditLogId))) return ALREADY_UNDONE;
  if (!eligibleKinds(entry).includes(kind)) return { ok: false, reason: 'ineligible', error: `this message can't be marked as ${kind}` };

  const undoing = kind === 'false_positive' && REMOVED_ACTIONS.includes(entry.action);
  const incident = undoing ? findIncident(entry) : null;
  const incidentUndone = incident !== null && countKeepingStrike(incident, entry.id) === 0;
  const undone = incidentUndone ? undoIncident(incident) : NOTHING_UNDONE;

  const values = { kind, note: note || null, ...undone, message_restored: undoing ? ('pending' as const) : null, created_at: Date.now() };
  const correction = getOrm()
    .insert(corrections)
    .values({ audit_log_id: auditLogId, contact_id: entry.contact_id, ...values })
    .onConflictDoUpdate({ target: corrections.audit_log_id, set: values })
    .returning()
    .get();
  emitControlEvent('audit-log');
  return { ok: true, correction, entry, incident: incidentUndone ? incident : null };
}

/**
 * Undoes the strike and the warning of messages that were all marked as
 * mistakes before that strike was recorded, which the feedback itself had
 * nothing to find of. Returns whether there was one to undo.
 */
export function undoStrikeRecordedLate(openerId: number): boolean {
  return atomically(() => {
    const incident = loadUndo(openerId)?.incident;
    if (!incident || incident.warning.action === WARNING_WITHDRAWN_ACTION) return false;
    getOrm().update(corrections).set(undoIncident(incident)).where(eq(corrections.audit_log_id, openerId)).run();
    return true;
  });
}

/** Takes feedback back. Refused once it has restored a message: the strike and the warning are already gone. */
export function removeCorrection(auditLogId: number): RemovalResult {
  const entry = findEntry(auditLogId);
  const correction = findCorrection(auditLogId);
  if (!entry || !correction) return { ...NOT_FOUND, error: 'no feedback on this message' };
  if (isUndone(entry, correction)) return ALREADY_UNDONE;
  getOrm().delete(corrections).where(eq(corrections.id, correction.id)).run();
  emitControlEvent('audit-log');
  return { ok: true };
}

export function saveUndoSteps(auditLogId: number, steps: Partial<UndoSteps>): void {
  getOrm().update(corrections).set(steps).where(eq(corrections.audit_log_id, auditLogId)).run();
  emitControlEvent('audit-log');
}

/** Corrections made since `since` that WhatsApp has not finished undoing. */
export function listPendingUndos(since: number): CorrectionRecord[] {
  return getOrm()
    .select()
    .from(corrections)
    .where(
      and(
        gte(corrections.created_at, since),
        or(eq(corrections.message_restored, 'pending'), eq(corrections.warning_withdrawn, 'pending'), eq(corrections.contact_unblocked, 'pending')),
      ),
    )
    .orderBy(corrections.id)
    .all();
}

/** The entry and incident behind a correction that undid something, for finishing what is still pending. */
export function loadUndo(auditLogId: number): { correction: CorrectionRecord; entry: AuditLogRecord; incident: Incident | null } | null {
  const entry = findEntry(auditLogId);
  const correction = findCorrection(auditLogId);
  if (!entry || !correction || !isUndone(entry, correction)) return null;
  const incident = findIncident(entry);
  return { correction, entry, incident: incident && countKeepingStrike(incident, entry.id) === 0 ? incident : null };
}

export function getCorrectionsByAuditLogId(auditLogIds: number[]): Map<number, CorrectionRecord> {
  if (auditLogIds.length === 0) return new Map();
  const rows = getOrm().select().from(corrections).where(inArray(corrections.audit_log_id, auditLogIds)).all();
  return new Map(rows.map((row) => [row.audit_log_id, row]));
}

export interface ReviewedEntry {
  auditLogId: number;
  contactId: string;
  message: string;
  createdAt: number;
  // What the classifier decided at the time. null = it failed.
  flagged: number | null;
  kind: CorrectionKind;
  note: string | null;
}

/** Reviewed messages with their correction, newest feedback first, for one contact or, with undefined, all of them. */
export function listReviewedMessages(contactId: string | undefined, limit: number): ReviewedEntry[] {
  return getOrm()
    .select({ auditLogId: auditLog.id, contactId: auditLog.contact_id, message: auditLog.message, createdAt: auditLog.created_at, flagged: auditLog.flagged, kind: corrections.kind, note: corrections.note })
    .from(corrections)
    .innerJoin(auditLog, eq(auditLog.id, corrections.audit_log_id))
    .where(contactId === undefined ? undefined : eq(corrections.contact_id, contactId))
    .orderBy(desc(corrections.created_at), desc(corrections.id))
    .limit(limit)
    .all();
}
