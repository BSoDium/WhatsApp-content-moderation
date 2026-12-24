import { createLogger } from '../cli/logger.ts';
import { withContactLock } from '../pipeline/contact-lock.ts';
import { resolveUnblock } from '../pipeline/unblock-resolution.ts';
import { getActiveBlock } from '../store/blocks.ts';
import { findCorrection, listPendingUndos, loadUndo, markCorrection, saveUndoSteps } from '../store/corrections.ts';
import type { CorrectionResult } from '../store/corrections.ts';
import type { Incident } from '../store/incidents.ts';
import { getNumberSetting } from '../store/settings.ts';
import { getStrikeCount } from '../store/strikes.ts';
import type { AuditLogRecord, CorrectionKind, CorrectionRecord, UndoStep } from '../types.ts';

interface FeedbackActions {
  /** Posts to the operator's own chat, which nobody else sees. */
  sendToSelf: (text: string) => Promise<unknown>;
  deleteForEveryone: (contactId: string, waMessageId: string) => Promise<unknown>;
  unblock: (contactId: string) => Promise<void>;
  contactName: (contactId: string) => string;
}

const logger = createLogger('feedback');

// WhatsApp lets a sender delete a message for everyone for a little over two days.
const RETRY_WINDOW_MS = 2 * 24 * 60 * 60 * 1000;

function hasPendingStep(correction: CorrectionRecord): boolean {
  return [correction.message_restored, correction.warning_withdrawn, correction.contact_unblocked].includes('pending');
}

function restoredText(contactName: string, message: string): string {
  return `↩️ Curtain removed this message from ${contactName} by mistake:\n\n${message}`;
}

/**
 * Acts on the operator's feedback about a verdict. A wrong removal is undone
 * as far as WhatsApp allows: a block that rested on the strike is lifted, the
 * warning is deleted for everyone, and the removed text is posted to the
 * operator's own chat, since "delete for me" can't be reversed in the original
 * one. Everything this app stores itself is undone by markCorrection.
 *
 * Fails open: a step WhatsApp refuses stays 'pending' on the correction,
 * and is tried again by sending the same feedback again or by `retryPending`.
 */
export function createFeedback({ sendToSelf, deleteForEveryone, unblock, contactName }: FeedbackActions) {
  const inFlight = new Map<number, Promise<void>>();

  async function attempt(step: string, entry: AuditLogRecord, run: () => Promise<unknown>): Promise<UndoStep> {
    try {
      await run();
      return 'done';
    } catch (err) {
      logger.error({ contactId: entry.contact_id, auditLogId: entry.id, step, error: err instanceof Error ? err.message : String(err) }, 'undoing a wrong removal failed; will try again');
      return 'pending';
    }
  }

  // Only a block set off by this incident's strike or a later one that needed it. One made by hand, by calls or from the phone stays.
  function liftBlock(entry: AuditLogRecord, incident: Incident, strikeReverted: boolean): Promise<UndoStep | null> {
    return withContactLock(entry.contact_id, async () => {
      const active = getActiveBlock(entry.contact_id);
      const cause = active?.cause_audit_log_id;
      if (!active || cause == null) return null;
      const restsOnStrike = cause === incident.opener.id || (strikeReverted && cause > incident.opener.id);
      if (!restsOnStrike || getStrikeCount(entry.contact_id) >= getNumberSetting('STRIKE_THRESHOLD')) return null;
      return attempt('unblock', entry, async () => {
        const outcome = await resolveUnblock(entry.contact_id, active.id, unblock);
        if (outcome.status === 'failed') throw new Error(outcome.error);
      });
    });
  }

  async function runUndo(auditLogId: number): Promise<void> {
    const undo = loadUndo(auditLogId);
    if (!undo) return;
    const { correction, entry, incident } = undo;

    // First, because a message can't be deleted for a contact who is blocked.
    if (incident && correction.contact_unblocked !== 'done') {
      const unblocked = await liftBlock(entry, incident, Boolean(correction.strike_reverted));
      // A block that ended by itself while this was pending needs no lifting any more.
      saveUndoSteps(auditLogId, { contact_unblocked: unblocked ?? (correction.contact_unblocked === 'pending' ? 'done' : null) });
    }
    const warningId = incident?.warning.wa_message_id;
    if (correction.warning_withdrawn === 'pending' && warningId) {
      saveUndoSteps(auditLogId, { warning_withdrawn: await attempt('withdraw warning', entry, () => deleteForEveryone(entry.contact_id, warningId)) });
    }
    if (correction.message_restored === 'pending') {
      const text = restoredText(contactName(entry.contact_id), entry.message);
      saveUndoSteps(auditLogId, { message_restored: await attempt('restore message', entry, () => sendToSelf(text)) });
    }
  }

  function undo(auditLogId: number): Promise<void> {
    const running = inFlight.get(auditLogId) ?? runUndo(auditLogId).finally(() => inFlight.delete(auditLogId));
    inFlight.set(auditLogId, running);
    return running;
  }

  async function give(auditLogId: number, kind: CorrectionKind, note?: string): Promise<CorrectionResult> {
    const result = markCorrection(auditLogId, kind, note);
    if (result.ok) {
      if (kind === 'false_positive') await undo(auditLogId);
      return { ...result, correction: findCorrection(auditLogId) ?? result.correction };
    }

    const existing = findCorrection(auditLogId);
    const unfinished = result.reason === 'already-marked' && kind === 'false_positive' && existing && hasPendingStep(existing);
    if (!unfinished) return result;
    await undo(auditLogId);
    const finished = loadUndo(auditLogId);
    return finished ? { ok: true, ...finished } : result;
  }

  /** Finishes what a dropped connection interrupted. Called whenever WhatsApp reconnects. */
  async function retryPending(now = Date.now()): Promise<void> {
    for (const { audit_log_id } of listPendingUndos(now - RETRY_WINDOW_MS)) await undo(audit_log_id);
  }

  return { give, retryPending };
}
