import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Ollama } from 'ollama';
import { ollamaFormat } from './ollama-format.ts';

process.env.DB_PATH = 'data/test-ollama-format.test.sqlite';
const { ollamaLlmClient } = await import('./llm-client.ts');

const SCHEMA = {
  type: 'object',
  properties: {
    words: { type: 'string' },
    target: { type: 'string', enum: ['user', 'no_one'] },
    reason: { type: 'string', maxLength: 20 },
    flagged: { type: 'boolean' },
  },
  required: ['words', 'target', 'reason', 'flagged'],
};

test('alphabetical order matches the order of the schema, past nine fields too', () => {
  const names = ['z', 'y', 'x', 'w', 'v', 'u', 't', 's', 'r', 'q', 'p'];
  const { format } = ollamaFormat({ properties: Object.fromEntries(names.map((name) => [name, { type: 'boolean' }])), required: names });
  const sent = Object.keys(format.properties);

  assert.deepEqual([...sent].sort(), sent);
  assert.deepEqual(sent.map((name) => name.slice(3)), names);
  assert.deepEqual(format.required, sent);
});

test('a lone field keeps its name', () => {
  const { format, restore } = ollamaFormat({ properties: { unwanted: { type: 'boolean' } }, required: ['unwanted'] });

  assert.deepEqual(Object.keys(format.properties), ['unwanted']);
  assert.deepEqual(format.required, ['unwanted']);
  assert.equal(restore('{"unwanted":true}'), '{"unwanted":true}');
});

test('limits free text only, and keeps a limit the schema sets', () => {
  const { properties } = ollamaFormat(SCHEMA).format as { properties: Record<string, { maxLength?: number }> };

  assert.ok(properties['01_words'].maxLength);
  assert.equal(properties['02_target'].maxLength, undefined);
  assert.equal(properties['03_reason'].maxLength, 20);
  assert.equal(properties['04_flagged'].maxLength, undefined);
});

function ollamaReplying(content: string) {
  const formats: unknown[] = [];
  const ollama = {
    chat: async ({ format }: { format?: unknown }) => {
      formats.push(format);
      return { message: { content }, done_reason: 'stop' };
    },
  } as unknown as Ollama;
  return { client: ollamaLlmClient(ollama), formats };
}

test('the Ollama client returns the fields under their own names', async () => {
  const { client } = ollamaReplying('{"01_words":"you","02_target":"user","03_reason":"insult","04_flagged":true}');
  const reply = await client.chat({ model: 'm', messages: [], format: SCHEMA, requiredKeys: ['flagged'] });

  assert.deepEqual(JSON.parse(reply.message.content), { words: 'you', target: 'user', reason: 'insult', flagged: true });
});

test('a reply without the required field, or without JSON, comes back untouched', async () => {
  for (const content of ['{"01_words":"you"}', 'I cannot help with that.']) {
    const { client } = ollamaReplying(content);
    assert.equal((await client.chat({ model: 'm', messages: [], format: SCHEMA, requiredKeys: ['flagged'] })).message.content, content);
  }
});

test('a plain text request carries no format', async () => {
  const { client, formats } = ollamaReplying('hello');
  assert.equal((await client.chat({ model: 'm', messages: [] })).message.content, 'hello');
  assert.deepEqual(formats, [undefined]);
});
