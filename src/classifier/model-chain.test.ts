import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseModelList, withModelChain } from './model-chain.ts';
import type { ChatRequest, LlmClient } from './llm-client.ts';

const REQUEST: ChatRequest = { model: 'first', messages: [{ role: 'user', content: 'hi' }], format: { type: 'object' }, requiredKeys: ['flagged'] };
const GOOD = '{"flagged":true}';

function chainOf(answers: Record<string, string | Error>, backups: string[], options: { timeoutMs?: number; signal?: AbortSignal } = {}) {
  const asked: string[] = [];
  const limits: number[] = [];
  const createClient = (limitMs: number): LlmClient => {
    limits.push(limitMs);
    return {
      chat: async ({ model }) => {
        asked.push(model);
        const answer = answers[model];
        if (answer instanceof Error) throw answer;
        return { message: { content: answer } };
      },
      listModels: async () => [],
    };
  };
  return { asked, limits, client: withModelChain(createClient, backups, { timeoutMs: 9000, ...options }) };
}

test('reads the list in order, without blanks', () => {
  assert.deepEqual(parseModelList(' b , ,c,'), ['b', 'c']);
  assert.deepEqual(parseModelList(''), []);
});

test('asks no backup while the first model answers', async () => {
  const { client, asked } = chainOf({ first: GOOD }, ['second']);
  assert.equal((await client.chat(REQUEST)).message.content, GOOD);
  assert.deepEqual(asked, ['first']);
});

test('goes on to the next model after an error or an unusable answer, naming each once', async () => {
  const { client, asked } = chainOf({ first: new Error('429'), second: 'not json', third: GOOD }, ['second', 'first', 'third']);
  assert.equal((await client.chat(REQUEST)).message.content, GOOD);
  assert.deepEqual(asked, ['first', 'second', 'third']);
});

test('shares the time limit, and passes on what a fast failure leaves', async () => {
  const { client, limits } = chainOf({ first: new Error('429'), second: new Error('429'), third: GOOD }, ['second', 'third']);
  await client.chat(REQUEST);
  assert.equal(limits[0], 3000);
  assert.ok(limits[1] > 4000 && limits[1] <= 4500);
  assert.ok(limits[2] > 8000 && limits[2] <= 9000);
});

test('fails with every reason when no model answers, and stops once cancelled', async () => {
  const { client } = chainOf({ first: new Error('429'), second: new Error('404') }, ['second']);
  await assert.rejects(client.chat(REQUEST), /first: 429; second: 404/);

  const cancelled = chainOf({ first: new Error('aborted'), second: GOOD }, ['second'], { signal: AbortSignal.abort() });
  await assert.rejects(cancelled.client.chat(REQUEST), /aborted/);
  assert.deepEqual(cancelled.asked, ['first']);
});
