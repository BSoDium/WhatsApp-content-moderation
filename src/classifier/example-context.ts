import { toConversationHistory } from '../pipeline/history.ts';
import { getMessages } from '../store/audit-log.ts';
import { getCorrectionsByAuditLogId } from '../store/corrections.ts';
import { getNumberSetting } from '../store/settings.ts';
import type { ConversationMessage } from './classifier.ts';

/**
 * The conversation as it stood just before an audit-log message, oldest
 * first, built the way the live pipeline builds it, so a replayed verdict
 * sees what the classifier would see.
 */
export function conversationBefore({ contactId, auditLogId, createdAt }: { contactId: string; auditLogId: number; createdAt: number }, limit = getNumberSetting('CLASSIFIER_HISTORY_LIMIT')): ConversationMessage[] {
  const rows = getMessages(contactId, limit + 1, createdAt)
    .filter((row) => row.id < auditLogId)
    .slice(0, limit);
  const corrections = [...getCorrectionsByAuditLogId(rows.map((row) => row.id)).values()];
  const wronglyRemoved = new Set(corrections.filter(({ kind }) => kind === 'false_positive').map((correction) => correction.audit_log_id));
  return toConversationHistory(rows, createdAt - getNumberSetting('REMOVED_CONTEXT_WINDOW_MS'), wronglyRemoved);
}
