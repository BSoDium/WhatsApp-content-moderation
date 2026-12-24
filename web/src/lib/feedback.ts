import type { AuditAction, AuditLogEntry, FeedbackKind, FeedbackUndo, UndoStep } from './types';

// Both mirror markCorrection's rules in src/store/corrections.ts, so the UI only offers what the server will accept.
const REMOVED_ACTIONS: ReadonlySet<AuditAction> = new Set(['delete+warn', 'delete', 'warn_failed']);
const FLAGGED_ACTIONS: ReadonlySet<AuditAction> = new Set([...REMOVED_ACTIONS, 'delete_failed', 'shadow']);
const PASSED_ACTIONS: ReadonlySet<AuditAction> = new Set(['none', 'shadow']);

/** What agreeing and disagreeing with an entry's verdict are recorded as. Null when there is no verdict to judge. */
export function feedbackKinds({ direction, classificationOk, flagged, action }: AuditLogEntry): { right: FeedbackKind; wrong: FeedbackKind } | null {
  if (direction !== 'them' || !classificationOk) return null;
  if (flagged === true && FLAGGED_ACTIONS.has(action)) return { right: 'confirmed_flag', wrong: 'false_positive' };
  if (flagged === false && PASSED_ACTIONS.has(action)) return { right: 'confirmed_pass', wrong: 'false_negative' };
  return null;
}

export function isRemoved({ action }: AuditLogEntry): boolean {
  return REMOVED_ACTIONS.has(action);
}

export interface MistakePrompt {
  title: string;
  description: string;
  submitLabel: string;
}

const LEARNS = 'Curtain learns from it for this contact.';
const RESTORE_TITLE = 'Restore this message?';

/** What the thumbs-down of an entry says and does. */
export function mistakePrompt(entry: AuditLogEntry): MistakePrompt {
  if (!entry.flagged) return { title: 'Did Curtain miss this?', description: `${LEARNS} The message stays, and nothing is sent.`, submitLabel: 'Should have been removed' };
  if (entry.action === 'warn_failed') {
    return { title: RESTORE_TITLE, description: 'WhatsApp can’t put it back, so its text goes to your own chat.', submitLabel: 'Restore message' };
  }
  if (isRemoved(entry)) {
    return {
      title: RESTORE_TITLE,
      description: 'WhatsApp can’t put it back, so its text goes to your own chat. The warning, strike and any block it led to are undone.',
      submitLabel: 'Restore message',
    };
  }
  return { title: 'Was this message fine?', description: `${LEARNS} It was never removed, so there is nothing to undo.`, submitLabel: 'Should have passed' };
}

export interface UndoLine {
  text: string;
  done: boolean;
}

export function undoLines({ strikeReverted, warningWithdrawn, contactUnblocked, messageRestored }: FeedbackUndo): UndoLine[] {
  const steps: { step: UndoStep; done: string; pending: string }[] = [
    { step: messageRestored, done: 'Text sent to your own chat', pending: 'Send the text to your own chat' },
    { step: strikeReverted ? 'done' : null, done: 'Strike given back', pending: '' },
    { step: warningWithdrawn, done: 'Warning deleted for everyone', pending: 'Delete the warning' },
    { step: contactUnblocked, done: 'Contact unblocked', pending: 'Unblock the contact' },
  ];
  return steps.flatMap(({ step, done, pending }) => (step === null ? [] : [{ text: step === 'done' ? done : pending, done: step === 'done' }]));
}

export function isUndoPending(undo: FeedbackUndo): boolean {
  return undoLines(undo).some(({ done }) => !done);
}
