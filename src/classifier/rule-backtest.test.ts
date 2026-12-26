import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import type { BacktestProgress } from './rule-backtest.ts';

process.env.DB_PATH = 'data/test-rule-backtest.test.sqlite';

const { backtestRule } = await import('./rule-backtest.ts');
const { logMessage } = await import('../store/audit-log.ts');
const { markCorrection } = await import('../store/corrections.ts');
const { addMonitored, setAbout, setContext } = await import('../store/monitored-contacts.ts');

after(() => {
  for (const ext of ['', '-wal', '-shm']) rmSync(`${process.env.DB_PATH}${ext}`, { force: true });
});

const FLAGGED = { ok: true, flagged: true, category: 'insult', reason: 'rude' } as const;
const PASSED = { ok: true, flagged: false, category: 'none', reason: '' } as const;

function log(contactId: string, message: string, flagged: boolean, createdAt: number) {
  return logMessage({ contactId, direction: 'them', message, classification: flagged ? FLAGGED : PASSED, action: flagged ? 'delete' : 'none', createdAt });
}

function example(contactId: string, message: string, flagged: boolean, acceptable: boolean, createdAt: number) {
  return { auditLogId: log(contactId, message, flagged, createdAt), contactId, message, createdAt, savedFlagged: flagged, acceptable, note: null };
}

// A classifier that flags exactly the messages containing one of the rule's words.
const classify = (async ({ message, contactContext = '' }: { message: string; contactContext?: string }) => ({
  ...PASSED,
  flagged: contactContext.split(' ').some((word) => word !== '' && message.includes(word)),
})) as never;

test('scores both rules on the reviewed messages and reports the other messages that would flip', async () => {
  const contact = 'bt@s.whatsapp.net';
  const missed = example(contact, 'call me back', false, false, 1000);
  const wrongFlag = example(contact, 'see you', true, true, 2000);
  const stillMissed = example(contact, 'answer now', false, false, 2500);
  for (const { auditLogId, acceptable } of [missed, wrongFlag, stillMissed]) markCorrection(auditLogId, acceptable ? 'false_positive' : 'false_negative');
  log(contact, 'call me later', false, 3000);
  log(contact, 'thanks', false, 4000);
  const progress: BacktestProgress[] = [];

  const result = await backtestRule({ scope: 'contact', currentRule: 'see', candidate: 'call', classify, examples: [missed, wrongFlag, stillMissed], onProgress: (step) => progress.push(step) });

  assert.deepEqual(result.summary, { labelled: 3, correctBefore: 0, correctNow: 2, failed: 0, checkedUnlabelled: 2 });
  assert.deepEqual(result.stillWrong.map(({ message, nowFlagged }) => ({ message, nowFlagged })), [{ message: 'answer now', nowFlagged: false }]);
  assert.deepEqual(result.flips.map(({ message, nowFlagged }) => ({ message, nowFlagged })), [{ message: 'call me later', nowFlagged: true }]);
  assert.deepEqual(result.ratedOutcomes, [{ before: false, now: true }, { before: false, now: true }, { before: false, now: false }]);
  assert.deepEqual(result.otherOutcomes, [false, true]);
  assert.deepEqual(progress.map(({ judging }) => judging), ['call me back', 'see you', 'answer now', 'thanks', 'call me later', null]);
  assert.deepEqual(progress.map(({ backtest }) => backtest.ratedOutcomes.length + backtest.otherOutcomes.length), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(progress.map(({ msPerMessage }) => msPerMessage !== null), [false, false, false, true, true, true]);
});

test("scores today's rule, not the verdict recorded under an older one", async () => {
  const contact = 'bt-old-rule@s.whatsapp.net';
  const fixedSince = example(contact, 'call me back', false, false, 1000);
  markCorrection(fixedSince.auditLogId, 'false_negative');
  log(contact, 'call me later', false, 2000);

  const result = await backtestRule({ scope: 'contact', currentRule: 'call', candidate: 'call back', classify, examples: [fixedSince] });

  assert.equal(result.summary.correctBefore, 1);
  assert.deepEqual(result.flips, [], "today's rule already flags it, so the candidate changes nothing");
});

test("an unreviewed message judged like its saved verdict takes one call, so undoing a newer rule there goes unnoticed", async () => {
  const contact = 'bt-recorded@s.whatsapp.net';
  const reviewed = example(contact, 'answer now', false, false, 1000);
  markCorrection(reviewed.auditLogId, 'false_negative');
  log(contact, 'call me later', false, 2000);

  const asked: string[] = [];
  const counting = (async (input: { message: string; contactContext?: string }) => (asked.push(`${input.contactContext}: ${input.message}`), (classify as (given: unknown) => unknown)(input))) as never;

  const result = await backtestRule({ scope: 'contact', currentRule: 'call', candidate: 'answer', classify: counting, examples: [reviewed] });

  assert.deepEqual(asked, ['answer: answer now', 'call: answer now', 'answer: call me later']);
  assert.deepEqual(result.flips, []);
});

test("today's rule is asked again about a reviewed message the candidate gets wrong, so losing an earlier fix shows in the scores", async () => {
  const contact = 'bt-lost-fix@s.whatsapp.net';
  const reviewed = example(contact, 'call me back', false, false, 1000);
  markCorrection(reviewed.auditLogId, 'false_negative');

  const { summary } = await backtestRule({ scope: 'contact', currentRule: 'call', candidate: 'answer', classify, examples: [reviewed] });

  assert.deepEqual([summary.correctBefore, summary.correctNow], [1, 0]);
});

test("an unreviewed message only counts as checked when both rules were tried on it", async () => {
  const contact = 'bt-half@s.whatsapp.net';
  const reviewed = example(contact, 'answer now', false, false, 1000);
  markCorrection(reviewed.auditLogId, 'false_negative');
  log(contact, 'call me later', false, 2000);
  const failsOnCurrentRule = (async ({ contactContext }: { contactContext?: string }) => (contactContext === 'old' ? { ok: false, error: 'timeout' } : FLAGGED)) as never;

  const result = await backtestRule({ scope: 'contact', currentRule: 'old', candidate: 'new', classify: failsOnCurrentRule, examples: [reviewed] });

  assert.equal(result.summary.checkedUnlabelled, 0);
});

test('a classifier failure is counted as failed, never as a verdict or a flip', async () => {
  const contact = 'bt-fail@s.whatsapp.net';
  const reviewed = example(contact, 'hello', false, true, 1000);
  log(contact, 'other', false, 2000);
  const failing = (async () => ({ ok: false, error: 'timeout' })) as never;

  const result = await backtestRule({ scope: 'global', currentRule: 'old', candidate: 'new', classify: failing, examples: [reviewed] });

  assert.deepEqual(result.summary, { labelled: 1, correctBefore: 0, correctNow: 0, failed: 1, checkedUnlabelled: 0 });
  assert.deepEqual([result.stillWrong, result.flips], [[], []]);
  assert.deepEqual([result.ratedOutcomes, result.otherOutcomes], [[null], [null, null]]);
});

test("a global rule is tested as the policy, together with each contact's own context and without feedback", async () => {
  const contact = 'bt-scope@s.whatsapp.net';
  addMonitored(contact);
  setContext(contact, 'CONTACT RULE');
  const reviewed = example(contact, 'hi', true, true, 1000);
  markCorrection(reviewed.auditLogId, 'false_positive');
  const calls: unknown[] = [];
  const spy = (async (input: { contactContext?: string; reviewed?: unknown }, { policy }: { policy?: string }) => (calls.push({ context: input.contactContext, policy, reviewed: input.reviewed }), PASSED)) as never;

  await backtestRule({ scope: 'global', currentRule: 'OLD', candidate: 'NEW', classify: spy, examples: [reviewed] });
  await backtestRule({ scope: 'contact', currentRule: '', candidate: 'DRAFT', classify: spy, examples: [reviewed] });

  assert.deepEqual(calls, [
    { context: 'CONTACT RULE', policy: 'NEW', reviewed: undefined },
    { context: 'CONTACT RULE', policy: 'OLD', reviewed: undefined },
    { context: 'DRAFT', policy: undefined, reviewed: undefined },
    { context: '', policy: undefined, reviewed: undefined },
  ]);
});

test("judges with what live moderation knows: the user's name, who the contact is and when it was sent", async () => {
  const contact = 'bt-known@s.whatsapp.net';
  addMonitored(contact);
  setAbout(contact, 'My landlord.');
  const seen: object[] = [];
  const recording = (async (input: { contactAbout?: string; userNames?: string[]; sentAt?: number }) => (seen.push(input), PASSED)) as never;

  await backtestRule({ scope: 'contact', currentRule: 'a', candidate: 'b', classify: recording, userNames: ['Tom'], examples: [example(contact, 'one', false, true, 1000)] });

  const [{ contactAbout, userNames, sentAt }] = seen as { contactAbout?: string; userNames?: string[]; sentAt?: number }[];
  assert.deepEqual({ contactAbout, userNames, sentAt }, { contactAbout: 'My landlord.', userNames: ['Tom'], sentAt: 1000 });
});

test('an aborted signal stops the backtest before its next message', async () => {
  const contact = 'bt-abort@s.whatsapp.net';
  const controller = new AbortController();
  let calls = 0;
  const abortingClassify = (async () => {
    calls += 1;
    controller.abort();
    return { ok: false, error: 'aborted' };
  }) as never;

  await backtestRule({ scope: 'contact', currentRule: 'a', candidate: 'b', classify: abortingClassify, signal: controller.signal, examples: [example(contact, 'one', false, true, 1000), example(contact, 'two', false, true, 2000)] });

  assert.equal(calls, 1);
});
