import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';

process.env.DB_PATH = 'data/test-classifier-traces.test.sqlite';

const { entriesWithTrace, getClassifierTrace, saveClassifierTrace } = await import('./classifier-traces.ts');
const { closeDb } = await import('./db.ts');
const { MAX_CLASSIFIER_TRACES } = await import('./settings.ts');

after(() => {
  closeDb();
  for (const ext of ['', '-wal', '-shm']) rmSync(`${process.env.DB_PATH}${ext}`, { force: true });
});

const EXCHANGE = { purpose: 'verdict', backend: 'ollama', request: { model: 'm', messages: [] }, reply: '{"flagged":true}', reasoning: null, answeredBy: 'm', error: null, durationMs: 12 } as const;

test('keeps the newest traces only', () => {
  for (let id = 1; id <= MAX_CLASSIFIER_TRACES + 2; id++) saveClassifierTrace(id, [EXCHANGE]);

  assert.deepEqual([...entriesWithTrace([1, 2, 3, 4])], [3, 4]);
  assert.deepEqual(getClassifierTrace(MAX_CLASSIFIER_TRACES + 2), [EXCHANGE]);
  assert.equal(getClassifierTrace(1), null);
});

test('a trace that cannot be stored does not throw', () => {
  assert.doesNotThrow(() => saveClassifierTrace(3, [EXCHANGE]));
});
