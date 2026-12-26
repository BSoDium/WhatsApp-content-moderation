import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';

process.env.DB_PATH = 'data/test-contact-merge.test.sqlite';

const { mergeContacts, refileAfterMerge, separateNumber } = await import('./contact-merge.ts');
const { listMergedNumbers, numbersOf, personOf } = await import('./contact-links.ts');
const { chatOf, getAuditLog, logMessage } = await import('./audit-log.ts');
const { createBlock, getActiveBlock, getActiveBlocks } = await import('./blocks.ts');
const { getCallState, recordCallStrike, recordUnansweredCall } = await import('./call-strikes.ts');
const { markCorrection } = await import('./corrections.ts');
const { findIncident } = await import('./incidents.ts');
const { addMonitored, getMonitored, isMonitored, setAbout, setContext, setEscalationEnabled } = await import('./monitored-contacts.ts');
const { getStrikeCount, recordStrike } = await import('./strikes.ts');

after(() => {
  for (const ext of ['', '-wal', '-shm']) rmSync(`${process.env.DB_PATH}${ext}`, { force: true });
});

let next = 0;
function newPair(): [string, string] {
  next += 1;
  return [`person-${next}@s.whatsapp.net`, `other-${next}@s.whatsapp.net`];
}

function incident(contactId: string, chatId = contactId): number {
  const id = logMessage({ contactId, chatId, direction: 'them', message: `from ${chatId}`, classification: { ok: true, flagged: true, category: 'insult', reason: 'rude' }, action: 'delete+warn' });
  recordStrike(contactId);
  logMessage({ contactId, chatId, direction: 'me', message: 'stop', classification: { ok: true, flagged: false, category: 'warning', reason: 'sent' }, action: 'warning_sent' });
  return id;
}

const chatsOf = (contactId: string) => getAuditLog(contactId).map(chatOf);

test('merging gives one history and one strike count, and separating takes them apart again', () => {
  const [person, other] = newPair();
  incident(person);
  incident(other);
  incident(other);

  mergeContacts(person, other);

  assert.equal(personOf(other), person);
  assert.deepEqual(numbersOf(other), [person, other]);
  assert.deepEqual(listMergedNumbers().get(person), [other]);
  assert.equal(getStrikeCount(person), 3);
  assert.equal(getStrikeCount(other), 0);
  assert.equal(getAuditLog(other).length, 0);
  assert.deepEqual(new Set(chatsOf(person)), new Set([person, other]));

  separateNumber(other);

  assert.deepEqual(numbersOf(person), [person]);
  assert.equal(getStrikeCount(person), 1);
  assert.equal(getStrikeCount(other), 2);
  assert.deepEqual(chatsOf(person), [person, person]);
  assert.deepEqual(chatsOf(other), [other, other, other, other]);
});

test('what the other number earns while merged goes with it', () => {
  const [person, other] = newPair();
  mergeContacts(person, other);
  incident(person, other);

  separateNumber(other);

  assert.equal(getStrikeCount(person), 0);
  assert.equal(getStrikeCount(other), 1);
});

test('merging keeps the settings of the contact merged into and both texts of each kind', () => {
  const [person, other] = newPair();
  for (const contactId of [person, other]) addMonitored(contactId);
  setEscalationEnabled(person, false);
  setContext(person, 'Jokes a lot.');
  setContext(other, 'Work number.');
  setAbout(other, 'My landlord.');

  mergeContacts(person, other);

  assert.equal(isMonitored(other), false);
  assert.equal(getMonitored(person)?.escalationEnabled, false);
  assert.equal(getMonitored(person)?.context, 'Jokes a lot.\nWork number.');
  assert.equal(getMonitored(person)?.about, 'My landlord.');

  separateNumber(other);
  assert.equal(getMonitored(other)?.escalationEnabled, false);
});

test('a contact that was not moderated takes over the moderation of the other', () => {
  const [person, other] = newPair();
  addMonitored(other);
  mergeContacts(person, other);
  assert.equal(isMonitored(person), true);
});

test('two blocks become the one that lasts longest, and separating leaves both numbers with an end', () => {
  const [person, other] = newPair();
  const later = Date.now() + 2_000_000;
  createBlock(person, Date.now() + 1_000_000);
  createBlock(other, later);

  mergeContacts(person, other);
  assert.equal(getActiveBlock(person)?.unblock_at, later);
  assert.equal(getActiveBlocks().filter(({ contact_id }) => contact_id === person || contact_id === other).length, 1);

  separateNumber(other);
  assert.equal(getActiveBlock(person)?.unblock_at, later);
  assert.equal(getActiveBlock(other)?.unblock_at, later);
});

test('call counters add up', () => {
  const [person, other] = newPair();
  recordUnansweredCall(person);
  recordUnansweredCall(other);
  recordCallStrike(other);
  mergeContacts(person, other);
  const { unansweredCount, strikeCount } = getCallState(person);
  assert.deepEqual({ unansweredCount, strikeCount }, { unansweredCount: 2, strikeCount: 1 });
});

test('a warning is only ever tied to a removal in the same chat', () => {
  const [person, other] = newPair();
  mergeContacts(person, other);
  const flagged = { ok: true, flagged: true, category: 'insult', reason: 'rude' } as const;
  const sent = { ok: true, flagged: false, category: 'warning', reason: 'sent' } as const;
  const opener = logMessage({ contactId: person, direction: 'them', message: 'a', classification: flagged, action: 'delete+warn' });
  logMessage({ contactId: person, chatId: other, direction: 'me', message: 'to the other number', classification: sent, action: 'warning_sent' });
  logMessage({ contactId: person, direction: 'me', message: 'to this number', classification: sent, action: 'warning_sent' });

  const row = getAuditLog(person).find(({ id }) => id === opener);
  assert.ok(row);
  assert.equal(findIncident(row)?.warning?.message, 'to this number');
});

test('a correction follows its message, so a strike given back stays given back', () => {
  const [person, other] = newPair();
  const wrong = incident(other);
  incident(other);
  mergeContacts(person, other);
  assert.ok(markCorrection(wrong, 'false_positive').ok);
  assert.equal(getStrikeCount(person), 1);

  separateNumber(other);
  assert.equal(getStrikeCount(other), 1);
  assert.equal(getStrikeCount(person), 0);
});

test('merging a contact that already has two numbers keeps all three', () => {
  const [person, other] = newPair();
  const [, third] = newPair();
  incident(third);
  mergeContacts(other, third);
  mergeContacts(person, other);

  assert.deepEqual(new Set(numbersOf(third)), new Set([person, other, third]));
  separateNumber(third);
  assert.deepEqual(numbersOf(person), [person, other]);
  assert.deepEqual(chatsOf(third), [third, third]);
});

test('a burst that was running during a merge or a separation is filed where it belongs', () => {
  const [person, other] = newPair();
  mergeContacts(person, other);
  incident(other);
  refileAfterMerge(other, other);
  assert.equal(getStrikeCount(person), 1);
  assert.equal(getAuditLog(other).length, 0);

  separateNumber(other);
  logMessage({ contactId: person, chatId: other, direction: 'them', message: 'late', classification: { ok: true, flagged: false, category: 'none', reason: '' }, action: 'none' });
  refileAfterMerge(other, person);
  assert.equal(getAuditLog(person).length, 0);
  assert.equal(getAuditLog(other).length, 3);
});
