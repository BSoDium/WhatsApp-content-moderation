import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractJsonReply, withoutReasoning } from './json-reply.ts';

const FORMAT = { type: 'object', properties: { flagged: { type: 'boolean' } }, required: ['flagged'] };
const SCHEMA = { format: FORMAT };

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

test('refuses to choose between two objects that disagree', () => {
  assert.equal(extractJsonReply('{"flagged":true}\nThe contact also pasted {"flagged":false}', SCHEMA), null);
  assert.equal(extractJsonReply('{"flagged":true}\nAgain: {"flagged":true}', SCHEMA), '{"flagged":true}');
});

test('ignores an unrelated object after the answer, and braces inside strings', () => {
  const answer = '{"flagged":true,"reason":"wrote \\"}{\\" twice"}';
  assert.equal(extractJsonReply(`${answer}\nNote: {"like":1}`, SCHEMA), answer);
});

test('requiredKeys narrows the check to the fields the caller reads', () => {
  const format = { ...FORMAT, properties: { ...FORMAT.properties, target: { type: 'string' } }, required: ['target', 'flagged'] };
  const reply = '{"target":null,"flagged":true}';
  assert.equal(extractJsonReply(reply, { format }), null);
  assert.equal(extractJsonReply(reply, { format, requiredKeys: ['flagged'] }), reply);
});

test('a value outside the enum is not an answer', () => {
  const format = { properties: { language: { type: 'string', enum: ['French'] } }, required: ['language'] };
  assert.equal(extractJsonReply('{"language":"fr"}', { format }), null);
});

test('withoutReasoning drops closed, unopened and unclosed reasoning', () => {
  assert.equal(withoutReasoning('<think> </think> Hello'), 'Hello');
  assert.equal(withoutReasoning('draft {"flagged":true}</think>{"flagged":false}'), '{"flagged":false}');
  assert.equal(withoutReasoning('<think>draft {"flagged":true} but'), '');
});
