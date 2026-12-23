import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';

const { createOpenAiClient } = await import('./openai-client.ts');

interface Seen {
  method?: string;
  url?: string;
  authorization?: string;
  body: Record<string, unknown>;
}

type Responder = (seen: Seen, res: ServerResponse) => void;

const seen: Seen[] = [];
let responder: Responder = () => {};

const server = createServer((req: IncomingMessage, res: ServerResponse) => {
  const chunks: Buffer[] = [];
  req.on('data', (chunk: Buffer) => chunks.push(chunk));
  req.on('end', () => {
    const raw = Buffer.concat(chunks).toString();
    const entry: Seen = { method: req.method, url: req.url, authorization: req.headers.authorization, body: raw ? JSON.parse(raw) : {} };
    seen.push(entry);
    responder(entry, res);
  });
});
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address() as { port: number };
const BASE = `http://127.0.0.1:${port}/v1/`;

after(() => server.close());

function reply(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

function client(overrides = {}) {
  seen.length = 0;
  return createOpenAiClient({ baseUrl: BASE, apiKey: 'sk-test', timeoutMs: 2000, ...overrides });
}

const SCHEMA = { type: 'object', properties: { flagged: { type: 'boolean' } }, required: ['flagged'] };

test('posts the chat to /chat/completions with the key, mapped options and a JSON schema', async () => {
  responder = (_seen, res) => reply(res, 200, { choices: [{ message: { content: '{"flagged":false}' }, finish_reason: 'stop' }] });

  const result = await client().chat({
    model: 'm',
    messages: [{ role: 'user', content: 'hi' }],
    format: SCHEMA,
    options: { temperature: 0.2, num_predict: 50, repeat_penalty: 1.1 },
  });

  assert.deepEqual(result, { message: { content: '{"flagged":false}' } });
  assert.equal(seen[0].method, 'POST');
  assert.equal(seen[0].url, '/v1/chat/completions');
  assert.equal(seen[0].authorization, 'Bearer sk-test');
  assert.deepEqual(seen[0].body, {
    model: 'm',
    messages: [{ role: 'user', content: 'hi' }],
    stream: false,
    temperature: 0.2,
    max_tokens: 50,
    response_format: { type: 'json_schema', json_schema: { name: 'response', strict: false, schema: SCHEMA } },
  });
});

test('sends no Authorization header and no response_format when there is no key or schema', async () => {
  responder = (_seen, res) => reply(res, 200, { choices: [{ message: { content: 'hello' } }] });

  await client({ apiKey: '' }).chat({ model: 'm', messages: [] });

  assert.equal(seen[0].authorization, undefined);
  assert.equal('response_format' in seen[0].body, false);
});

test('a reply cut off at the token limit is reported as done_reason length', async () => {
  responder = (_seen, res) => reply(res, 200, { choices: [{ message: { content: 'partial' }, finish_reason: 'length' }] });

  const result = await client().chat({ model: 'm', messages: [] });

  assert.equal(result.done_reason, 'length');
});

test('retries in plain JSON mode, with the schema in the prompt, when the server rejects json_schema', async () => {
  responder = (entry, res) => {
    const format = entry.body.response_format as { type: string };
    if (format.type === 'json_schema') return reply(res, 400, { error: 'unsupported response_format' });
    reply(res, 200, { choices: [{ message: { content: '{"flagged":true}' } }] });
  };

  const result = await client().chat({ model: 'json-mode', messages: [{ role: 'user', content: 'hi' }], format: SCHEMA });

  assert.equal(result.message.content, '{"flagged":true}');
  assert.equal(seen.length, 2);
  assert.deepEqual(seen[1].body.response_format, { type: 'json_object' });
  const messages = seen[1].body.messages as { role: string; content: string }[];
  assert.match(messages.at(-1)?.content ?? '', /JSON schema/);
});

test('remembers a refused json_schema, so the next call for that model goes straight to JSON mode', async () => {
  responder = (entry, res) => {
    const format = entry.body.response_format as { type: string };
    if (format.type === 'json_schema') return reply(res, 400, { error: 'response_format json_schema is not supported' });
    reply(res, 200, { choices: [{ message: { content: '{"flagged":false}' } }] });
  };

  await client().chat({ model: 'remembered', messages: [], format: SCHEMA });
  const second = client();
  await second.chat({ model: 'remembered', messages: [], format: SCHEMA });

  assert.equal(seen.length, 1);
  assert.deepEqual(seen[0].body.response_format, { type: 'json_object' });
});

test('retries with the schema in the prompt when the server accepts json_schema but ignores it, and remembers that', async () => {
  responder = (entry, res) => {
    const { type } = entry.body.response_format as { type: string };
    reply(res, 200, { choices: [{ message: { content: type === 'json_schema' ? 'Not a violation.' : '```json\n{"flagged":true}\n```' } }] });
  };

  const first = await client().chat({ model: 'ignores-schema', messages: [], format: SCHEMA });
  assert.equal(first.message.content, '{"flagged":true}');
  assert.equal(seen.length, 2);

  await client().chat({ model: 'ignores-schema', messages: [], format: SCHEMA });
  assert.equal(seen.length, 1);
});

test('a model that never returns the asked JSON is retried once, then its reply is handed back unparsed', async () => {
  responder = (_seen, res) => reply(res, 200, { choices: [{ message: { content: 'I cannot help with that.' } }] });

  const result = await client().chat({ model: 'refuses', messages: [], format: SCHEMA });

  assert.equal(result.message.content, 'I cannot help with that.');
  assert.equal(seen.length, 2);
});

test('a JSON reply cut off at the token limit is not retried', async () => {
  responder = (_seen, res) => reply(res, 200, { choices: [{ message: { content: '{"flag' }, finish_reason: 'length' }] });

  const result = await client().chat({ model: 'cut-off', messages: [], format: SCHEMA });

  assert.equal(result.done_reason, 'length');
  assert.equal(seen.length, 1);
});

test('a 400 that names no adjustable parameter is not retried', async () => {
  responder = (_seen, res) => reply(res, 400, { error: 'model not found' });

  await assert.rejects(client().chat({ model: 'missing', messages: [], format: SCHEMA }), /returned 400.*model not found/);
  assert.equal(seen.length, 1);
});

test('drops temperature and renames max_tokens for models that refuse them', async () => {
  responder = (entry, res) => {
    if ('temperature' in entry.body) return reply(res, 400, { error: { message: "Unsupported value: 'temperature' does not support 0" } });
    if ('max_tokens' in entry.body) return reply(res, 400, { error: { message: "Unsupported parameter: 'max_tokens'. Use 'max_completion_tokens' instead." } });
    reply(res, 200, { choices: [{ message: { content: 'ok' } }] });
  };

  const result = await client().chat({ model: 'reasoning', messages: [], options: { temperature: 0, num_predict: 40 } });

  assert.equal(result.message.content, 'ok');
  assert.equal(seen.length, 3);
  assert.equal('temperature' in seen[2].body, false);
  assert.equal(seen[2].body.max_completion_tokens, 40);
});

test('the timeout covers the retry too, not each request separately', async () => {
  responder = (entry, res) => {
    const format = entry.body.response_format as { type: string };
    if (format.type === 'json_schema') setTimeout(() => reply(res, 400, { error: 'json_schema unsupported' }), 60);
  };

  const started = Date.now();
  await assert.rejects(client({ timeoutMs: 100 }).chat({ model: 'slow', messages: [], format: SCHEMA }));
  assert.ok(Date.now() - started < 180);
});

test('a non-2xx status throws with a short preview of the body', async () => {
  responder = (_seen, res) => reply(res, 401, { error: 'bad key' });

  await assert.rejects(client().chat({ model: 'm', messages: [] }), /returned 401.*bad key/);
});

test('a reply with no message content throws', async () => {
  responder = (_seen, res) => reply(res, 200, { choices: [] });

  await assert.rejects(client().chat({ model: 'm', messages: [] }), /no message content/);
});

test('an unset base URL throws before any request is made', async () => {
  await assert.rejects(client({ baseUrl: '  ' }).chat({ model: 'm', messages: [] }), /base URL is not set/);
  assert.equal(seen.length, 0);
});

test('a request that exceeds the timeout fails', async () => {
  responder = () => {};

  await assert.rejects(client({ timeoutMs: 50 }).chat({ model: 'm', messages: [] }));
});

test('listModels returns the ids from /models without sizes', async () => {
  responder = (_seen, res) => reply(res, 200, { data: [{ id: 'gpt-x' }, { id: 'llama' }, { nope: 1 }] });

  const models = await client().listModels();

  assert.equal(seen[0].method, 'GET');
  assert.equal(seen[0].url, '/v1/models');
  assert.deepEqual(models, [{ name: 'gpt-x', sizeBytes: null }, { name: 'llama', sizeBytes: null }]);
});
