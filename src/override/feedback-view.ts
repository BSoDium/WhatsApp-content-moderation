import { countKeepingStrike, getCorrectionsByAuditLogId, isUndone } from '../store/corrections.ts';
import { findIncident } from '../store/incidents.ts';
import type { AuditLogRecord, CorrectionKind, CorrectionRecord, UndoStep } from '../types.ts';

export interface FeedbackView {
  kind: CorrectionKind;
  note: string | null;
  createdAt: number;
  // Set once the feedback has undone a removal, which also makes it permanent.
  undo: {
    strikeReverted: boolean;
    messageRestored: UndoStep | null;
    warningWithdrawn: UndoStep | null;
    contactUnblocked: UndoStep | null;
    // Other messages under the same warning that still justify its strike.
    keepingStrike: number;
  } | null;
}

function viewUndo(entry: AuditLogRecord, correction: CorrectionRecord): FeedbackView['undo'] {
  if (!isUndone(entry, correction)) return null;
  const incident = findIncident(entry);
  // The strike, the warning and the block are recorded on whichever message was marked last, but belong to all of them.
  const shared = incident ? [...getCorrectionsByAuditLogId(incident.removed.map((row) => row.id)).values()] : [correction];
  return {
    strikeReverted: shared.some((each) => each.strike_reverted === 1),
    messageRestored: correction.message_restored,
    warningWithdrawn: shared.find((each) => each.warning_withdrawn)?.warning_withdrawn ?? null,
    contactUnblocked: shared.find((each) => each.contact_unblocked)?.contact_unblocked ?? null,
    keepingStrike: incident ? countKeepingStrike(incident, entry.id) : 0,
  };
}

/** What the control app shows about the feedback on each of these entries, keyed by entry id. */
export function viewFeedback(entries: AuditLogRecord[]): Map<number, FeedbackView> {
  const corrections = getCorrectionsByAuditLogId(entries.map((entry) => entry.id));
  return new Map(
    entries.flatMap((entry) => {
      const correction = corrections.get(entry.id);
      if (!correction) return [];
      const { kind, note, created_at } = correction;
      return [[entry.id, { kind, note, createdAt: created_at, undo: viewUndo(entry, correction) }] as const];
    }),
  );
}
