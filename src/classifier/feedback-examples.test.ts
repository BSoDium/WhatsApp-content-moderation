import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';

process.env.DB_PATH = 'data/test-feedback-examples.test.sqlite';

const { loadFeedbackExamples } = await import('./feedback-examples.ts');
const { logMessage } = await import('../store/audit-log.ts');
const { markCorrection } = await import('../store/corrections.ts');

after(() => {
  for (const ext of ['', '-wal', '-shm']) rmSync(`${process.env.DB_PATH}${ext}`, { force: true });
});

function review(contactId: string, message: string, flagged: boolean, agree: boolean, note?: string): void {
  const id = logMessage({ contactId, direction: 'them', message, classification: { ok: true, flagged, category: 'x', reason: 'y' }, action: 'shadow' });
  const kind = flagged ? (agree ? 'confirmed_flag' : 'false_positive') : agree ? 'confirmed_pass' : 'false_negative';
  assert.ok(markCorrection(id, kind, note).ok);
}

test('each feedback says whether it corrected the model, and only this contact counts', () => {
  const contact = 'order@s.whatsapp.net';
  review(contact, 'gros bisous', true, false, 'friendly');
  review(contact, 'you never call', false, false);
  review(contact, 'see you', false, true);
  review(contact, 'you idiot', true, true);
  review('someone-else@s.whatsapp.net', 'not theirs', true, false);

  assert.deepEqual(loadFeedbackExamples(contact), [
    { text: 'you idiot', acceptable: false, mistake: false, note: undefined },
    { text: 'see you', acceptable: true, mistake: false, note: undefined },
    { text: 'you never call', acceptable: false, mistake: true, note: undefined },
    { text: 'gros bisous', acceptable: true, mistake: true, note: 'friendly' },
  ]);
});

test('the newest feedback on the same text wins', () => {
  const contact = 'latest@s.whatsapp.net';
  review(contact, 'Haha nul', true, true);
  review(contact, 'haha nul !', true, false);
  assert.deepEqual(loadFeedbackExamples(contact).map(({ acceptable }) => acceptable), [true]);
});
