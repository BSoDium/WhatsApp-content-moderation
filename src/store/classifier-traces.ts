import { desc, eq, inArray, lte } from 'drizzle-orm';
import { createLogger } from '../cli/logger.ts';
import { getOrm } from './db.ts';
import { classifierTraces } from './schema.ts';
import { MAX_CLASSIFIER_TRACES } from './settings.ts';
import type { ClassifierExchange } from '../types.ts';

const logger = createLogger('classifier-traces');

function dropOldTraces(): void {
  const orm = getOrm();
  const newestToDrop = orm.select({ id: classifierTraces.audit_log_id }).from(classifierTraces).orderBy(desc(classifierTraces.audit_log_id)).limit(1).offset(MAX_CLASSIFIER_TRACES).get();
  if (newestToDrop) orm.delete(classifierTraces).where(lte(classifierTraces.audit_log_id, newestToDrop.id)).run();
}

/**
 * Keeps the model calls behind an audit log entry, dropping the oldest beyond
 * MAX_CLASSIFIER_TRACES. Never throws: debugging must not get in the way of
 * acting on the verdict.
 */
export function saveClassifierTrace(auditLogId: number, exchanges: ClassifierExchange[]): void {
  try {
    getOrm().insert(classifierTraces).values({ audit_log_id: auditLogId, exchanges }).run();
    dropOldTraces();
  } catch (err) {
    logger.error({ auditLogId, error: err instanceof Error ? err.message : String(err) }, 'could not keep the classifier trace');
  }
}

export function getClassifierTrace(auditLogId: number): ClassifierExchange[] | null {
  return getOrm().select().from(classifierTraces).where(eq(classifierTraces.audit_log_id, auditLogId)).get()?.exchanges ?? null;
}

/** Which of these audit log entries have a trace. */
export function entriesWithTrace(auditLogIds: number[]): ReadonlySet<number> {
  const rows = getOrm().select({ id: classifierTraces.audit_log_id }).from(classifierTraces).where(inArray(classifierTraces.audit_log_id, auditLogIds)).all();
  return new Set(rows.map(({ id }) => id));
}
