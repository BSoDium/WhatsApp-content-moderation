import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractJsonReply } from './json-reply.ts';

const SCHEMA = { type: 'object', properties: { flagged: { type: 'boolean' } }, required: ['flagged'] };

test('returns a bare JSON object unchanged', () => {
  assert.equal(extractJsonReply('{"flagged":true}', SCHEMA), '{"flagged":true}');
});

test('strips a code fence and surrounding prose', () => {
  assert.equal(extractJsonReply('Here you go:\n```json\n{"flagged":false}\n```\nAnything else?', SCHEMA), '{"flagged":false}');
});

test('skips braces in reasoning text before the answer', () => {
  assert.equal(extractJsonReply('<think>use {flagged}</think>{"flagged":true}', SCHEMA), '{"flagged":true}');
});

test('keeps nested objects whole', () => {
  const reply = '{"flagged":true,"detail":{"flagged":false}}';
  assert.equal(extractJsonReply(reply, SCHEMA), reply);
});

test('returns null for prose, truncated JSON, a non-object or an object missing a required key', () => {
  for (const reply of ['No violation.', '{"flagged":tr', '"flagged"', '{"verdict":"ok"}', '}{']) {
    assert.equal(extractJsonReply(reply, SCHEMA), null);
  }
});
