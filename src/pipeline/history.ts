import type { ConversationMessage } from '../classifier/classifier.ts';
import type { AuditLogRecord } from '../types.ts';

const WARNING_SENT_ACTION = 'warning_sent';
const REMOVED_ACTIONS = ['delete+warn', 'delete'];

/**
 * Turns audit rows (newest first, as getMessages returns them) into the
 * classifier's conversation history, oldest first. A removal only counts as
 * one if it happened at or after `removalCutoff` and is not among
 * `wronglyRemoved`, the ids the operator marked as mistakes: a message that
 * follows one of those must not be read as continuing a violation.
 */
export function toConversationHistory(rowsNewestFirst: AuditLogRecord[], removalCutoff: number, wronglyRemoved: ReadonlySet<number> = new Set()): ConversationMessage[] {
  return rowsNewestFirst.toReversed().map((row) => ({
    from: row.direction === 'me' ? 'me' : 'them',
    text: row.message,
    sentAt: row.created_at,
    automated: row.action === WARNING_SENT_ACTION,
    removedAs: REMOVED_ACTIONS.includes(row.action) && row.created_at >= removalCutoff && !wronglyRemoved.has(row.id) ? (row.category ?? 'violation') : undefined,
  }));
}
