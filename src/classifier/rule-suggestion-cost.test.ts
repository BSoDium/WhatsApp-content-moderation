import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';

process.env.DB_PATH = 'data/test-rule-suggestion-cost.test.sqlite';

const { estimateSuggestionCost } = await import('./rule-suggestion-cost.ts');
const { logMessage } = await import('../store/audit-log.ts');
const { markCorrection } = await import('../store/corrections.ts');

after(() => {
  for (const ext of ['', '-wal', '-shm']) rmSync(`${process.env.DB_PATH}${ext}`, { force: true });
});

const PASSED = { ok: true, flagged: false, category: 'none', reason: '' } as const;
const CONTACT = 'cost@s.whatsapp.net';

const receive = (message: string) => logMessage({ contactId: CONTACT, direction: 'them', message, classification: PASSED, action: 'none' });

test('nothing is estimated without feedback', () => {
  receive('hello');
  assert.equal(estimateSuggestionCost('global'), null);
});

test('counts writing the rule, each message once, each mistake a second time, and a short check for each message to flag', () => {
  markCorrection(receive('answer me'), 'false_negative');
  markCorrection(receive('good night'), 'confirmed_pass');

  const estimate = estimateSuggestionCost(CONTACT);

  assert.equal(estimate?.requests, 1 + 2 + 1 + 1 + 1);
  assert.ok(estimate.tokens > (estimate.requests - 1) * 1800);
});
