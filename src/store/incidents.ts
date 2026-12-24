import { and, asc, desc, eq, gt, gte, inArray, lt, lte } from 'drizzle-orm';
import { getOrm } from './db.ts';
import { auditLog } from './schema.ts';
import type { AuditLogRecord } from '../types.ts';

const STRIKE_OPENER_ACTION = 'delete+warn';
const REMOVED_ACTIONS = [STRIKE_OPENER_ACTION, 'delete'];
export const WARNING_SENT_ACTION = 'warning_sent';
export const WARNING_WITHDRAWN_ACTION = 'warning_withdrawn';
const WARNING_ACTIONS = [WARNING_SENT_ACTION, WARNING_WITHDRAWN_ACTION];

/** The messages one warning covered, which share a single strike. */
export interface Incident {
  opener: AuditLogRecord;
  warning: AuditLogRecord;
  removed: AuditLogRecord[];
}

function findWarningAfter(opener: AuditLogRecord): AuditLogRecord | undefined {
  return getOrm()
    .select()
    .from(auditLog)
    .where(and(eq(auditLog.contact_id, opener.contact_id), inArray(auditLog.action, WARNING_ACTIONS), gt(auditLog.id, opener.id)))
    .orderBy(asc(auditLog.id))
    .limit(1)
    .get();
}

/**
 * Finds the incident a removed message belongs to. The pipeline logs a burst's
 * removals, then its warning, so everything from the opener up to that warning
 * shares its strike. Null for a message removed later, while the warning was
 * still recent: it earned no strike and no warning of its own.
 */
export function findIncident(row: AuditLogRecord): Incident | null {
  if (!REMOVED_ACTIONS.includes(row.action)) return null;
  const orm = getOrm();
  const opener = orm
    .select()
    .from(auditLog)
    .where(and(eq(auditLog.contact_id, row.contact_id), eq(auditLog.action, STRIKE_OPENER_ACTION), lte(auditLog.id, row.id)))
    .orderBy(desc(auditLog.id))
    .limit(1)
    .get();
  const warning = opener && findWarningAfter(opener);
  if (!warning || row.id > warning.id) return null;

  const removed = orm
    .select()
    .from(auditLog)
    .where(and(eq(auditLog.contact_id, row.contact_id), inArray(auditLog.action, REMOVED_ACTIONS), gte(auditLog.id, opener.id), lt(auditLog.id, warning.id)))
    .orderBy(asc(auditLog.id))
    .all();
  return { opener, warning, removed };
}

/**
 * Finds the incident a warning was sent for by the warning's WhatsApp id, or
 * null when that id is not a warning. The id alone decides: a reaction names
 * its chat by phone number or by @lid, and the latter may not be known yet.
 */
export function findIncidentByWarning(warningWaMessageId: string): Incident | null {
  const orm = getOrm();
  const warning = orm
    .select()
    .from(auditLog)
    .where(and(eq(auditLog.wa_message_id, warningWaMessageId), inArray(auditLog.action, WARNING_ACTIONS)))
    .get();
  if (!warning) return null;
  const opener = orm
    .select()
    .from(auditLog)
    .where(and(eq(auditLog.contact_id, warning.contact_id), eq(auditLog.action, STRIKE_OPENER_ACTION), lt(auditLog.id, warning.id)))
    .orderBy(desc(auditLog.id))
    .limit(1)
    .get();
  const incident = opener && findIncident(opener);
  return incident && incident.warning.id === warning.id ? incident : null;
}
