import { test } from 'node:test';
import assert from 'node:assert/strict';
import { asLive, createBackgroundClient } from './background-client.ts';
import type { ChatRequest, ChatResponse, LlmClient } from './llm-client.ts';

const REQUEST: ChatRequest = { model: 'm', messages: [] };
const REPLY: ChatResponse = { message: { content: 'done' } };
const QUIET_MS = 20;

function deferred() {
  let resolve = () => {};
  const promise = new Promise<void>((done) => (resolve = done));
  return { promise, resolve };
}

function liveCall() {
  const { promise, resolve } = deferred();
  const client = asLive({ chat: async () => (await promise, REPLY), listModels: async () => [] });
  const call = client.chat(REQUEST);
  return { finish: () => (resolve(), call) };
}

// A model that only answers once `answer` is resolved, and fails as soon as its signal does.
function slowModel(answer: Promise<void>, started: AbortSignal[]) {
  return (signal: AbortSignal): LlmClient => ({
    chat: async () => {
      started.push(signal);
      await Promise.race([answer, new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)))]);
      return REPLY;
    },
    listModels: async () => [],
  });
}

const nextTick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

test('a background call waits until live moderation has been quiet', async () => {
  const live = liveCall();
  const started: AbortSignal[] = [];
  const background = createBackgroundClient(slowModel(Promise.resolve(), started), new AbortController().signal, { quietMs: QUIET_MS }).chat(REQUEST);

  await nextTick(QUIET_MS * 2);
  assert.equal(started.length, 0, 'not started while a message is being judged');
  await live.finish();
  assert.equal(started.length, 0, 'not started right after it either');

  assert.deepEqual(await background, REPLY);
  assert.equal(started.length, 1);
});

test('a live call cuts a background call off, which then starts over', async () => {
  await nextTick(QUIET_MS * 2);
  const answer = deferred();
  const started: AbortSignal[] = [];
  const background = createBackgroundClient(slowModel(answer.promise, started), new AbortController().signal, { quietMs: QUIET_MS }).chat(REQUEST);
  await nextTick();
  assert.equal(started.length, 1);

  const live = liveCall();
  assert.equal(started[0].aborted, true);
  await live.finish();
  answer.resolve();

  assert.deepEqual(await background, REPLY);
  assert.equal(started.length, 2);
});

test('a live call made in the same tick as a background call goes first', async () => {
  await nextTick(QUIET_MS * 2);
  const started: AbortSignal[] = [];
  const background = createBackgroundClient(slowModel(Promise.resolve(), started), new AbortController().signal, { quietMs: QUIET_MS }).chat(REQUEST);
  const live = liveCall();

  await nextTick(QUIET_MS);
  const startedMeanwhile = started.length;
  await live.finish();

  assert.equal(startedMeanwhile, 0);
  assert.deepEqual(await background, REPLY);
});

test('cancelling ends a running call and a waiting one', async () => {
  await nextTick(QUIET_MS * 2);
  const running = new AbortController();
  const runningCall = createBackgroundClient(slowModel(new Promise(() => {}), []), running.signal, { quietMs: QUIET_MS }).chat(REQUEST);
  await nextTick();
  running.abort();
  await assert.rejects(runningCall);

  const live = liveCall();
  const waiting = new AbortController();
  const waitingCall = createBackgroundClient(slowModel(Promise.resolve(), []), waiting.signal, { quietMs: QUIET_MS }).chat(REQUEST);
  waiting.abort();
  await assert.rejects(waitingCall);
  await live.finish();
});

test('a failure that is not a preemption is passed on', async () => {
  await nextTick(QUIET_MS * 2);
  const failing = (): LlmClient => ({ chat: async () => { throw new Error('model not found'); }, listModels: async () => [] });

  await assert.rejects(createBackgroundClient(failing, new AbortController().signal, { quietMs: QUIET_MS }).chat(REQUEST), /model not found/);
});

test('background calls start at least the gap apart', async () => {
  const starts: number[] = [];
  const createClient = (): LlmClient => ({ chat: async () => (starts.push(performance.now()), REPLY), listModels: async () => [] });
  const { chat } = createBackgroundClient(createClient, new AbortController().signal, { quietMs: 0, gapMs: 50 });

  await chat(REQUEST);
  await chat(REQUEST);

  const [first = 0, second = 0] = starts;
  assert.ok(second - first >= 49, `started ${second - first} ms apart`);
});
