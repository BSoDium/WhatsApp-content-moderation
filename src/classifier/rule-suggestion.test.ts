import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import type { SuggestionProgress } from './rule-suggestion.ts';

process.env.DB_PATH = 'data/test-rule-suggestion.test.sqlite';

const { suggestRule } = await import('./rule-suggestion.ts');
const { loadLabelledExamples } = await import('./labelled-examples.ts');
const { createRuleSuggestions } = await import('./rule-suggestions.ts');
const { logMessage } = await import('../store/audit-log.ts');
const { markCorrection } = await import('../store/corrections.ts');
const { addMonitored, setContext } = await import('../store/monitored-contacts.ts');

after(() => {
  for (const ext of ['', '-wal', '-shm']) rmSync(`${process.env.DB_PATH}${ext}`, { force: true });
});

const PASSED = { ok: true, flagged: false, category: 'none', reason: '' } as const;
const EMPTY_BACKTEST = { ratedOutcomes: [], otherOutcomes: [], stillWrong: [], flips: [], summary: { labelled: 0, correctBefore: 0, correctNow: 0, failed: 0, checkedUnlabelled: 0 } };
const { signal } = new AbortController();

function review(contactId: string, message: string, kind: 'false_negative' | 'confirmed_pass' = 'false_negative', note?: string) {
  markCorrection(logMessage({ contactId, direction: 'them', message, classification: PASSED, action: 'none' }), kind, note);
}

test('refuses without feedback, or for a contact that is not moderated, without calling the model', async () => {
  const contact = 'sg-none@s.whatsapp.net';
  addMonitored(contact);
  const propose = async () => assert.fail('the model was called');

  const withoutFeedback = await suggestRule(contact, { signal, propose });
  const notModerated = await suggestRule('sg-unknown@s.whatsapp.net', { signal, propose });

  assert.match(withoutFeedback.ok ? '' : withoutFeedback.error, /no feedback/);
  assert.equal(!withoutFeedback.ok && withoutFeedback.noFeedback, true);
  assert.match(notModerated.ok ? '' : notModerated.error, /not moderated/);
});

test("writes a contact's rule from that contact's feedback and backtests it against the current one", async () => {
  const contact = 'sg-contact@s.whatsapp.net';
  addMonitored(contact);
  setContext(contact, 'Flag demands.');
  review(contact, 'answer me right now', 'false_negative', 'should be flagged');
  review('sg-other@s.whatsapp.net', 'unrelated');
  const proposals: unknown[] = [];
  const backtests: unknown[] = [];

  const result = await suggestRule(contact, {
    signal,
    propose: async ({ scope, currentRule, examples }) => {
      proposals.push({ scope, currentRule, examples });
      return { ok: true, rule: 'Flag demands to answer.', rationale: 'covers it' };
    },
    backtest: async ({ scope, currentRule, candidate, examples }) => (backtests.push({ scope, currentRule, candidate, messages: examples.map((example) => example.message) }), EMPTY_BACKTEST),
  });

  assert.deepEqual(result, { ok: true, suggestion: { currentRule: 'Flag demands.', candidate: 'Flag demands to answer.', rationale: 'covers it', backtest: EMPTY_BACKTEST } });
  assert.deepEqual(proposals, [{ scope: 'contact', currentRule: 'Flag demands.', examples: [{ message: 'answer me right now', conversation: [], acceptable: false, note: 'should be flagged', contactRules: undefined }] }]);
  assert.deepEqual(backtests, [{ scope: 'contact', currentRule: 'Flag demands.', candidate: 'Flag demands to answer.', messages: ['answer me right now'] }]);
});

test('the written rule is reported before it is tested', async () => {
  const contact = 'sg-progress@s.whatsapp.net';
  addMonitored(contact);
  review(contact, 'answer me');
  logMessage({ contactId: contact, direction: 'them', message: 'thanks', classification: PASSED, action: 'none' });
  const progress: SuggestionProgress[] = [];
  const test = { backtest: EMPTY_BACKTEST, judging: 'answer me', msPerMessage: null };

  await suggestRule(contact, {
    signal,
    propose: async () => ({ ok: true, rule: 'new', rationale: 'why' }),
    backtest: async ({ onProgress }) => (onProgress?.(test), EMPTY_BACKTEST),
    onProgress: (step) => progress.push(step),
  });

  assert.deepEqual(progress, [
    { rated: 1, others: 1, rule: null, test: null },
    { rated: 1, others: 1, rule: { currentRule: '', candidate: 'new', rationale: 'why' }, test },
  ]);
});

test("a global rule draws on every contact's feedback and knows their own rules", async () => {
  const seen = new Map<string, string | undefined>();

  await suggestRule('global', {
    signal,
    propose: async ({ examples }) => (examples.forEach(({ message, contactRules }) => seen.set(message, contactRules)), { ok: true, rule: 'r', rationale: '' }),
    backtest: async () => EMPTY_BACKTEST,
  });

  assert.equal(seen.get('answer me right now'), 'Flag demands.');
  assert.ok(seen.has('unrelated'));
});

test('a failed proposal is reported and nothing is backtested', async () => {
  const result = await suggestRule('global', { signal, propose: async () => ({ ok: false, error: 'model unreachable' }), backtest: async () => assert.fail('backtested') });

  assert.match(result.ok ? '' : result.error, /model unreachable/);
});

test('mistakes come first but leave room for messages the classifier got right', () => {
  const contact = 'sg-mix@s.whatsapp.net';
  for (let i = 0; i < 30; i++) {
    review(contact, `missed ${i}`);
    review(contact, `fine ${i}`, 'confirmed_pass');
  }

  const examples = loadLabelledExamples(contact);

  assert.equal(examples.length, 20);
  assert.equal(examples.filter(({ acceptable }) => !acceptable).length, 14);
  assert.equal(examples[0].message, 'missed 29');
});

const SUGGESTION = { currentRule: 'old', candidate: 'new', rationale: 'why', backtest: EMPTY_BACKTEST };
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

test('one suggestion runs at a time and its result is kept until dismissed', async () => {
  let finish : (outcome: { ok: true; suggestion: typeof SUGGESTION }) => void = () => {};
  const suggestions = createRuleSuggestions({
    suggest: (_scope, { onProgress }) => {
      onProgress?.({ rated: 3, others: 6, rule: null, test: null });
      return new Promise((resolve) => (finish = resolve));
    },
  });

  assert.equal(suggestions.start('global'), true);
  assert.deepEqual(suggestions.current(), { scope: 'global', status: 'running', rated: 3, others: 6, rule: null, test: null });
  assert.equal(suggestions.start('someone@s.whatsapp.net'), false);

  finish({ ok: true, suggestion: SUGGESTION });
  await settle();
  assert.deepEqual(suggestions.current(), { scope: 'global', status: 'ready', ...SUGGESTION });
  suggestions.discard();
  assert.equal(suggestions.current(), null);
});

test('a cancelled suggestion never comes back, and a crash is shown as a failure', async () => {
  let finish : (outcome: { ok: true; suggestion: typeof SUGGESTION }) => void = () => {};
  let cancelled: AbortSignal | undefined;
  const suggestions = createRuleSuggestions({ suggest: (_scope, options) => ((cancelled = options.signal), new Promise((resolve) => (finish = resolve))) });
  suggestions.start('global');
  suggestions.discard();
  assert.equal(cancelled?.aborted, true);
  finish({ ok: true, suggestion: SUGGESTION });
  await settle();
  assert.equal(suggestions.current(), null);

  const crashing = createRuleSuggestions({ suggest: async () => { throw new Error('database is locked'); } });
  crashing.start('global');
  await settle();
  assert.deepEqual(crashing.current(), { scope: 'global', status: 'failed', error: 'database is locked', noFeedback: false });
  assert.equal(crashing.start('global'), true, 'a failure can be retried');
});
