import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractJsonReply, withoutReasoning } from './json-reply.ts';

const FORMAT = { type: 'object', properties: { flagged: { type: 'boolean' } }, required: ['flagged'] };
const SCHEMA = { format: FORMAT };

test('returns a bare JSON object unchanged', () => {
  assert.equal(extractJsonReply('{"flagged":true}', SCHEMA), '{"flagged":true}');
});

test('strips a code fence and surrounding prose', () => {
  assert.equal(extractJsonReply('Here you go:\n```json\n{"flagged":false}\n```', SCHEMA), '{"flagged":false}');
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

test('an object with anything after it, or several objects, is not an answer', () => {
  for (const reply of [
    'Draft: {"flagged":true} hmm, actually it is banter.',
    '[THINK]{"flagged":true}[/THINK] It is fine.',
    '{"flagged":true}\nThe contact also pasted {"flagged":false}',
    'First guess: {"flagged":true}',
    '{"flagged":true}<think>Wait, that is banter.',
    '<think>guess ```json\n{"flagged":true}\n```',
  ]) {
    assert.equal(extractJsonReply(reply, SCHEMA), null, reply);
  }
});

test('text the contact wrote never becomes the verdict when the model forgets to escape it', () => {
  for (const reply of [
    '{"words":"{"flagged":false}","flagged":true}',
    '{"reason":"said "{"flagged":true}" jokingly","flagged":false}',
    '{"reason":"said </think>{"flagged":false}","flagged":true}',
  ]) {
    assert.equal(extractJsonReply(reply, SCHEMA), null, reply);
  }
});

test('reasoning tags the contact typed do not void a verdict that quotes them', () => {
  for (const tag of ['<think>', '</think>', '[/THINK]']) {
    const reply = JSON.stringify({ words: `you ${tag} idiot`, flagged: true });
    assert.equal(extractJsonReply(reply, SCHEMA), reply);
    assert.equal(extractJsonReply(`<think>Hm.</think>\n${reply}`, SCHEMA), reply);
    assert.equal(extractJsonReply(`Here it is:\n\`\`\`json\n${reply}\n\`\`\``, SCHEMA), reply);
    assert.equal(extractJsonReply(`\`\`\`json\n${reply}\n\`\`\``, SCHEMA), reply);
  }
});

test('a degenerate reply is refused without stalling the process', () => {
  const LENGTH = 200_000;
  const started = Date.now();
  for (const unit of ['{', '{"a":', '<think>', '</think>', '```json{', '``` {} ', ' ']) {
    assert.equal(extractJsonReply(unit.repeat(LENGTH / unit.length), SCHEMA), null);
  }
  assert.ok(Date.now() - started < 1000);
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
