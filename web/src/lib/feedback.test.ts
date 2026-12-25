import { describe, expect, it } from 'vitest';
import { feedbackKinds, isUndoPending, mistakePrompt, pendingHint, undoLines, undoTitle } from './feedback';
import { FIXTURE_AUDIT_LOG } from './fixtures';
import type { AuditLogEntry, FeedbackUndo } from './types';

function entry(fields: Partial<AuditLogEntry>): AuditLogEntry {
  return { ...FIXTURE_AUDIT_LOG[0], ...fields };
}

const UNDO: FeedbackUndo = { strikeReverted: false, messageRestored: 'done', warningWithdrawn: null, contactUnblocked: null, keepingStrike: 0 };

describe('feedbackKinds', () => {
  it('follows the verdict', () => {
    expect(feedbackKinds(entry({ flagged: true, action: 'delete+warn' }))).toEqual({ right: 'confirmed_flag', wrong: 'false_positive' });
    expect(feedbackKinds(entry({ flagged: false, action: 'none' }))).toEqual({ right: 'confirmed_pass', wrong: 'false_negative' });
  });

  it('is null where the classifier gave no verdict on a message', () => {
    expect(feedbackKinds(entry({ direction: 'me', flagged: false, action: 'outgoing' }))).toBeNull();
    expect(feedbackKinds(entry({ classificationOk: false, flagged: null, action: 'classifier_error' }))).toBeNull();
    expect(feedbackKinds(entry({ flagged: true, action: 'call_shadow' }))).toBeNull();
  });
});

describe('mistakePrompt', () => {
  it('only offers to restore what was removed', () => {
    const label = (fields: Partial<AuditLogEntry>) => mistakePrompt(entry(fields)).submitLabel;
    expect(label({ flagged: true, action: 'delete' })).toBe('Restore message');
    expect(label({ flagged: true, action: 'shadow' })).toBe('Should have passed');
    expect(label({ flagged: true, action: 'delete_failed' })).toBe('Should have passed');
    expect(label({ flagged: false, action: 'none' })).toBe('Should have been removed');
  });
});

describe('undoLines', () => {
  it('leaves out what there was nothing to do for', () => {
    expect(undoLines(UNDO)).toEqual([{ text: 'Text sent to your own chat', done: true }]);
    expect(isUndoPending(UNDO)).toBe(false);
  });

  it('keeps what WhatsApp still has to do apart', () => {
    const pending: FeedbackUndo = { ...UNDO, strikeReverted: true, warningWithdrawn: 'pending' };
    expect(undoLines(pending).filter(({ done }) => !done)).toEqual([{ text: 'Delete the warning', done: false }]);
    expect(isUndoPending(pending)).toBe(true);
  });
});

describe('a pending undo', () => {
  it('counts as restored once the message itself is back', () => {
    expect(undoTitle({ ...UNDO, messageRestored: 'pending' })).toBe('Restoring message');
    expect(undoTitle({ ...UNDO, warningWithdrawn: 'pending' })).toBe('Message restored');
  });

  it('names the block only when the warning may be waiting on it', () => {
    expect(pendingHint({ ...UNDO, messageRestored: 'pending' })).toBe('Finishes when WhatsApp reconnects.');
    expect(pendingHint({ ...UNDO, warningWithdrawn: 'pending', contactUnblocked: 'pending' })).toBe('Finishes when WhatsApp reconnects.');
    expect(pendingHint({ ...UNDO, warningWithdrawn: 'pending' })).toContain('or the contact is unblocked');
  });
});
