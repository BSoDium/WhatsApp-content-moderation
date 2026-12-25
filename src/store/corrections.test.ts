import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';

process.env.DB_PATH = 'data/test-corrections.test.sqlite';

const { markCorrection, removeCorrection, getCorrectionsByAuditLogId } = await import('./corrections.ts');
const { getAuditLog, getLastActionAt, logMessage } = await import('./audit-log.ts');
const { getStrikeCount, recordStrike, resetStrikes } = await import('./strikes.ts');
const { getDb, getOrm } = await import('./db.ts');
const { strikes } = await import('./schema.ts');
const { eq } = await import('drizzle-orm');

after(() => {
  for (const ext of ['', '-wal', '-shm']) rmSync(`${process.env.DB_PATH}${ext}`, { force: true });
});

const FLAGGED = { ok: true, flagged: true, category: 'insult', reason: 'rude' } as const;
const PASSED = { ok: true, flagged: false, category: 'none', reason: '' } as const;

function log(contactId: string, classification: Parameters<typeof logMessage>[0]['classification'], action: string, direction: 'me' | 'them' = 'them', createdAt?: number) {
  return logMessage({ contactId, direction, message: 'text', classification, action, createdAt });
}

// Mirrors the pipeline's order: the opener is logged, the strike recorded, then the warning logged.
function incident(contactId: string, openedAt?: number): number {
  const id = log(contactId, FLAGGED, 'delete+warn', 'them', openedAt);
  recordStrike(contactId);
  log(contactId, { ok: true, flagged: false, category: 'warning', reason: 'automated warning sent' }, 'warning_sent', 'me');
  return id;
}

function decayTo(contactId: string, count: number): void {
  getOrm().update(strikes).set({ count }).where(eq(strikes.contact_id, contactId)).run();
}

test('a false positive on the strike-opening message gives the strike back', () => {
  const contact = 'fp-strike@s.whatsapp.net';
  incident(contact);
  const id = incident(contact);

  const result = markCorrection(id, 'false_positive', 'was banter');

  assert.ok(result.ok);
  assert.equal(result.correction.strike_reverted, 1);
  assert.equal(result.correction.note, 'was banter');
  assert.equal(getStrikeCount(contact), 1);
});

test('a false positive on a follow-up deletion leaves the strike count alone', () => {
  const contact = 'fp-follow-up@s.whatsapp.net';
  recordStrike(contact);
  const id = log(contact, FLAGGED, 'delete');

  const result = markCorrection(id, 'false_positive');

  assert.ok(result.ok);
  assert.equal(result.correction.strike_reverted, 0);
  assert.equal(getStrikeCount(contact), 1);
});

test('a shadow-mode false positive is recorded with no strike to give back', () => {
  const id = log('fp-shadow@s.whatsapp.net', FLAGGED, 'shadow');

  const result = markCorrection(id, 'false_positive');

  assert.ok(result.ok);
  assert.equal(result.correction.strike_reverted, 0);
});

test('a message can only be marked once, so a strike is never returned twice', () => {
  const contact = 'twice@s.whatsapp.net';
  incident(contact);
  const id = incident(contact);

  assert.ok(markCorrection(id, 'false_positive').ok);
  const second = markCorrection(id, 'false_positive');

  assert.deepEqual(second.ok === false && second.reason, 'already-marked');
  assert.equal(getStrikeCount(contact), 1);
});

test('a false negative is recorded without touching strikes', () => {
  const contact = 'fn@s.whatsapp.net';
  recordStrike(contact);
  const id = log(contact, PASSED, 'none');

  const result = markCorrection(id, 'false_negative');

  assert.ok(result.ok);
  assert.equal(result.correction.kind, 'false_negative');
  assert.equal(getStrikeCount(contact), 1);
});

test('the kind must match what the classifier decided', () => {
  const flagged = log('mismatch@s.whatsapp.net', FLAGGED, 'delete+warn');
  const passed = log('mismatch@s.whatsapp.net', PASSED, 'none');

  assert.equal(markCorrection(flagged, 'false_negative').ok, false);
  assert.equal(markCorrection(passed, 'false_positive').ok, false);
});

test('outgoing rows and classifier errors cannot be marked', () => {
  const outgoing = log('ineligible@s.whatsapp.net', PASSED, 'outgoing', 'me');
  const errored = log('ineligible@s.whatsapp.net', { ok: false, error: 'timeout' }, 'classifier_error');

  assert.equal(markCorrection(outgoing, 'false_negative').ok, false);
  assert.equal(markCorrection(errored, 'false_negative').ok, false);
});

test('an unknown audit log id is not found', () => {
  const result = markCorrection(999_999, 'false_positive');

  assert.equal(result.ok === false && result.reason, 'not-found');
});

test('a strike shared by several messages is given back only once all of them are marked', () => {
  const contact = 'shared@s.whatsapp.net';
  const opener = log(contact, FLAGGED, 'delete+warn');
  const second = log(contact, FLAGGED, 'delete');
  recordStrike(contact);
  log(contact, { ok: true, flagged: false, category: 'warning', reason: '' }, 'warning_sent', 'me');

  const first = markCorrection(opener, 'false_positive');
  assert.equal(first.ok && first.correction.strike_reverted, 0);
  assert.equal(getStrikeCount(contact), 1);
  assert.notEqual(getLastActionAt(contact, 'warning_sent'), null);

  const last = markCorrection(second, 'false_positive');
  assert.equal(last.ok && last.correction.strike_reverted, 1);
  assert.equal(getStrikeCount(contact), 0);
  assert.equal(getLastActionAt(contact, 'warning_sent'), null, 'a withdrawn warning no longer opens a cooldown');
});

test('agreeing with a verdict is recorded, can be replaced by a mistake, and can be taken back', () => {
  const contact = 'agree@s.whatsapp.net';
  const id = incident(contact);

  assert.ok(markCorrection(id, 'confirmed_flag').ok);
  assert.equal(getStrikeCount(contact), 1);
  assert.ok(removeCorrection(id).ok);
  assert.equal(getCorrectionsByAuditLogId([id]).size, 0);

  assert.ok(markCorrection(id, 'confirmed_flag').ok);
  const replaced = markCorrection(id, 'false_positive');
  assert.equal(replaced.ok && replaced.correction.strike_reverted, 1);
  assert.equal(getStrikeCount(contact), 0);
});

test('feedback that restored a message is permanent', () => {
  const contact = 'permanent@s.whatsapp.net';
  const id = incident(contact);
  markCorrection(id, 'false_positive');

  assert.equal(markCorrection(id, 'confirmed_flag').ok, false);
  const removal = removeCorrection(id);
  assert.equal(removal.ok === false && removal.reason, 'already-marked');
  assert.equal(getAuditLog(contact).length, 2);
});

test('feedback on a missed message can be taken back', () => {
  const id = log('missed@s.whatsapp.net', PASSED, 'none');
  markCorrection(id, 'false_negative', 'guilt-tripping');

  assert.ok(removeCorrection(id).ok);
  assert.equal(removeCorrection(id).ok, false);
});

test('getCorrectionsByAuditLogId returns only the requested rows, keyed by id', () => {
  const marked = log('lookup@s.whatsapp.net', PASSED, 'none');
  const unmarked = log('lookup@s.whatsapp.net', PASSED, 'none');
  markCorrection(marked, 'false_negative');

  const found = getCorrectionsByAuditLogId([marked, unmarked]);

  assert.deepEqual([...found.keys()], [marked]);
  assert.equal(getCorrectionsByAuditLogId([]).size, 0);
});

test('a false positive on a strike that has already decayed leaves the newer strikes alone', () => {
  const contact = 'decayed@s.whatsapp.net';
  const older = incident(contact);
  const newer = incident(contact);
  decayTo(contact, 1);

  const result = markCorrection(older, 'false_positive');

  assert.ok(result.ok);
  assert.equal(result.correction.strike_reverted, 0);
  assert.equal(getStrikeCount(contact), 1);
  assert.ok(markCorrection(newer, 'false_positive').ok);
  assert.equal(getStrikeCount(contact), 0);
});

test('a strike recorded late for an old message is judged by when it was recorded, not by the message age', () => {
  const contact = 'late@s.whatsapp.net';
  const threeDaysMs = 3 * 24 * 60 * 60 * 1000;
  const id = incident(contact, Date.now() - threeDaysMs);

  const result = markCorrection(id, 'false_positive');

  assert.ok(result.ok);
  assert.equal(result.correction.strike_reverted, 1);
  assert.equal(getStrikeCount(contact), 0);
});

test('a false positive from before a manual reset leaves strikes earned after it alone', () => {
  const contact = 'reset@s.whatsapp.net';
  const beforeReset = incident(contact);
  resetStrikes(contact);
  incident(contact);

  const result = markCorrection(beforeReset, 'false_positive');

  assert.ok(result.ok);
  assert.equal(result.correction.strike_reverted, 0);
  assert.equal(getStrikeCount(contact), 1);
});

test('a strike already given back no longer shields an older one', () => {
  const contact = 'both@s.whatsapp.net';
  const older = incident(contact);
  const newer = incident(contact);

  assert.ok(markCorrection(newer, 'false_positive').ok);
  const result = markCorrection(older, 'false_positive');

  assert.ok(result.ok);
  assert.equal(result.correction.strike_reverted, 1);
  assert.equal(getStrikeCount(contact), 0);
});

test('a deleted message whose warning failed can be marked, with no strike to give back', () => {
  const contact = 'warn-failed@s.whatsapp.net';
  incident(contact);
  const id = log(contact, FLAGGED, 'warn_failed');

  const result = markCorrection(id, 'false_positive');

  assert.ok(result.ok);
  assert.equal(result.correction.strike_reverted, 0);
  assert.equal(getStrikeCount(contact), 1);
});

test('a false positive when the contact has no strikes left records no revert', () => {
  const contact = 'no-strikes@s.whatsapp.net';
  const id = log(contact, FLAGGED, 'delete+warn');

  const result = markCorrection(id, 'false_positive');

  assert.ok(result.ok);
  assert.equal(result.correction.strike_reverted, 0);
});

const HOUR_MS = 60 * 60 * 1000;

// Strikes as the pipeline would have left them, one at each of these times.
function strikesAt(contactId: string, times: number[], count: number): number[] {
  const openers = times.map((time) => {
    const id = log(contactId, FLAGGED, 'delete+warn', 'them', time);
    log(contactId, { ok: true, flagged: false, category: 'warning', reason: '' }, 'warning_sent', 'me', time);
    return id;
  });
  getOrm().insert(strikes).values({ contact_id: contactId, count, updated_at: times[times.length - 1] }).run();
  return openers;
}

test('undoing a strike also undoes the decay it held up for the older ones', () => {
  const contact = 'timer@s.whatsapp.net';
  const now = Date.now();
  const first = now - 25 * HOUR_MS;
  const [, mistake] = strikesAt(contact, [first, now - 2 * HOUR_MS], 2);

  assert.ok(markCorrection(mistake, 'false_positive').ok);

  assert.equal(getStrikeCount(contact), 0, 'the first strike would have been forgiven an hour ago');
});

test('the strike left after an undo keeps its own decay timer', () => {
  const contact = 'own-timer@s.whatsapp.net';
  const now = Date.now();
  const first = now - 23 * HOUR_MS;
  const [, mistake] = strikesAt(contact, [first, now - 2 * HOUR_MS], 2);

  assert.ok(markCorrection(mistake, 'false_positive').ok);

  assert.equal(getStrikeCount(contact), 1);
  assert.equal(getOrm().select().from(strikes).where(eq(strikes.contact_id, contact)).get()?.updated_at, first);
});

test('a correction that fails to save gives nothing back, so trying again cannot give a strike back twice', () => {
  const contact = 'atomic@s.whatsapp.net';
  incident(contact);
  const id = incident(contact);
  getDb().exec("CREATE TRIGGER fail_corrections BEFORE INSERT ON corrections BEGIN SELECT RAISE(ABORT, 'disk full'); END");
  try {
    assert.throws(() => markCorrection(id, 'false_positive'));
  } finally {
    getDb().exec('DROP TRIGGER fail_corrections');
  }

  assert.equal(getStrikeCount(contact), 2);
  assert.equal(getAuditLog(contact).filter((row) => row.action === 'warning_sent').length, 2);
  assert.ok(markCorrection(id, 'false_positive').ok);
  assert.equal(getStrikeCount(contact), 1);
});

test('a strike whose warning was never logged does not borrow the warning of the next one', () => {
  const contact = 'no-warning@s.whatsapp.net';
  const orphan = log(contact, FLAGGED, 'delete+warn');
  recordStrike(contact);
  const next = incident(contact);
  assert.ok(markCorrection(next, 'false_positive').ok);

  const result = markCorrection(orphan, 'false_positive');

  assert.equal(result.ok && result.incident, null);
  assert.equal(result.ok && result.correction.warning_withdrawn, null);
});
