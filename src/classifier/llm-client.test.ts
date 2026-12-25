import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';

process.env.DB_PATH = 'data/test-llm-client.test.sqlite';

const { apiHost, classifierModel, createLlmClient, withFallback } = await import('./llm-client.ts');
const { setSetting } = await import('../store/settings.ts');

after(() => {
  for (const ext of ['', '-wal', '-shm']) rmSync(`${process.env.DB_PATH}${ext}`, { force: true });
});

test('the openai provider fails fast, with no network call, when no base URL is configured', async () => {
  setSetting('LLM_PROVIDER', 'openai');
  setSetting('LLM_BASE_URL', '');

  setSetting('LLM_FALLBACK', '0');

  await assert.rejects(createLlmClient(1000).chat({ model: 'm', messages: [] }), /API base URL is not set/);
});

test('the openai provider is chosen from the setting on every call', async () => {
  const calls: string[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    calls.push(String(input));
    return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }), { status: 200 });
  }) as typeof fetch;
  try {
    setSetting('LLM_PROVIDER', 'openai');
    setSetting('LLM_BASE_URL', 'https://llm.example/v1');
    const result = await createLlmClient(1000).chat({ model: 'm', messages: [] });

    assert.equal(result.message.content, 'ok');
    assert.deepEqual(calls, ['https://llm.example/v1/chat/completions']);
  } finally {
    globalThis.fetch = realFetch;
  }
});

const FLAG_REQUEST = { model: 'big', messages: [], format: { properties: { flagged: { type: 'boolean' } }, required: ['flagged'] } };

function fakeClient(reply: () => string) {
  const models: string[] = [];
  const client = {
    chat: async ({ model }: { model: string }) => {
      models.push(model);
      return { message: { content: reply() } };
    },
    listModels: async () => [],
  };
  return { client, models };
}

function failing(message: string) {
  return fakeClient(() => {
    throw new Error(message);
  });
}

test('a good API reply never reaches the local model', async () => {
  const local = fakeClient(() => '{"flagged":false}');
  const reply = await withFallback(fakeClient(() => '{"flagged":true}').client, () => local.client, 'small').chat(FLAG_REQUEST);

  assert.equal(reply.message.content, '{"flagged":true}');
  assert.deepEqual(local.models, []);
});

test('the local model answers, under its own name, when the API fails', async () => {
  const local = fakeClient(() => '{"flagged":true}');
  const reply = await withFallback(failing('429').client, () => local.client, 'small').chat(FLAG_REQUEST);

  assert.equal(reply.message.content, '{"flagged":true}');
  assert.deepEqual(local.models, ['small']);
});

test('the local model answers when the API reply is unusable', async () => {
  for (const bad of ['', 'I cannot help with that.', '{"flagged":"yes"}']) {
    const local = fakeClient(() => '{"flagged":true}');
    await withFallback(fakeClient(() => bad).client, () => local.client, 'small').chat(FLAG_REQUEST);
    assert.deepEqual(local.models, ['small'], `for the reply ${JSON.stringify(bad)}`);
  }
});

test('reports both failures when the local model fails too', async () => {
  await assert.rejects(withFallback(failing('429').client, () => failing('ECONNREFUSED').client, 'small').chat(FLAG_REQUEST), /429; local fallback: ECONNREFUSED/);
});

test('each provider keeps its own model', () => {
  setSetting('LLM_MODEL', 'auto:smart');
  setSetting('LLM_PROVIDER', 'openai');
  assert.equal(classifierModel(), 'auto:smart');
  setSetting('LLM_PROVIDER', 'ollama');
  assert.equal(classifierModel(), 'llama3.2:3b');
});

test('an unusable Ollama host does not stop a working API', async () => {
  const brokenLocal = () => {
    throw new Error('Invalid URL');
  };
  const reply = await withFallback(fakeClient(() => '{"flagged":true}').client, brokenLocal, 'small').chat(FLAG_REQUEST);

  assert.equal(reply.message.content, '{"flagged":true}');
});

test('a JSON reply cut off at the token limit goes to the local model', async () => {
  const local = fakeClient(() => '{"flagged":false}');
  const cutOff = { chat: async () => ({ message: { content: 'First guess {"flagged":true} but' }, done_reason: 'length' }), listModels: async () => [] };
  const reply = await withFallback(cutOff, () => local.client, 'small').chat(FLAG_REQUEST);

  assert.deepEqual(reply, {
    message: { content: '{"flagged":false}' },
    model: 'small',
    source: { backend: 'ollama', model: 'small', answeredBy: null, host: null, router: null, fallbackError: 'reply was cut off' },
  });
});

test('apiHost names where messages go, and nothing while they stay on Ollama', () => {
  setSetting('LLM_BASE_URL', 'https://llm.example.com/api/v1');
  setSetting('LLM_PROVIDER', 'ollama');
  assert.equal(apiHost(), null);
  setSetting('LLM_PROVIDER', 'openai');
  assert.equal(apiHost(), 'llm.example.com');
  setSetting('LLM_PROVIDER', 'ollama');
});
