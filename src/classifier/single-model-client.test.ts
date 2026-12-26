import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { ChatRequest, ChatResponse } from './llm-client.ts';
import type { ModelSource } from '../types.ts';
import { createSingleModelClient, modelBehind } from './single-model-client.ts';

const REQUEST: ChatRequest = { model: 'auto', messages: [{ role: 'user', content: 'hi' }] };
const ROUTED: ModelSource = { backend: 'api', model: 'auto', answeredBy: 'vendor/model-a', host: 'router.example', router: { name: 'FreeLLMAPI', provider: 'vendor' }, fallbackError: null };
const { signal } = new AbortController();

function reply(source: ModelSource): ChatResponse {
  return { message: { content: '{}' }, source };
}

function setUp(answer: (asked: string[]) => ChatResponse, source = ROUTED) {
  const asked: string[] = [];
  const backends: string[] = [];
  let firstCalls = 0;
  const first = { chat: async () => ((firstCalls += 1), reply(source)) };
  const clientFor = (backend: ModelSource['backend']) => (backends.push(backend), { chat: async ({ model }: ChatRequest) => (asked.push(model), answer(asked)) });
  return { asked, backends, firstCalls: () => firstCalls, client: createSingleModelClient(first, clientFor, { cancelled: signal, retryWaitMs: 1 }) };
}

test('asks the model that gave the first reply for every later one, by name', async () => {
  const { client, asked, backends, firstCalls } = setUp(() => reply(ROUTED));

  for (let i = 0; i < 3; i++) await client.chat(REQUEST);

  assert.equal(firstCalls(), 1);
  assert.deepEqual(asked, ['vendor/model-a', 'vendor/model-a']);
  assert.deepEqual(backends, ['api']);
});

test('tries the same model again, then fails at once instead of making every call wait', async () => {
  const { client, asked } = setUp((calls) => {
    if (calls.length === 1 || calls.length > 2) throw new Error('rate limited');
    return reply(ROUTED);
  });
  await client.chat(REQUEST);

  await client.chat(REQUEST);
  assert.equal(asked.length, 2, 'one failure, then an answer');

  await assert.rejects(client.chat(REQUEST), /vendor\/model-a stopped answering: rate limited/);
  const callsBefore = asked.length;
  await assert.rejects(client.chat(REQUEST), /stopped answering/);
  assert.equal(asked.length, callsBefore);
});

test("only a router's answer names another model than the one asked for", () => {
  assert.equal(modelBehind(ROUTED), 'vendor/model-a');
  assert.equal(modelBehind({ ...ROUTED, answeredBy: null }), 'auto');
  assert.equal(modelBehind({ ...ROUTED, model: 'gpt', answeredBy: 'gpt-2026-01-01', router: null }), 'gpt');
});
