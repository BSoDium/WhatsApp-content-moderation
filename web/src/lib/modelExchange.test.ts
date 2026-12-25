import { expect, it } from 'vitest';
import { exchangeSummary, readableReply, splitRequest } from './modelExchange';
import type { ClassifierExchange } from './types';

const EXCHANGE: ClassifierExchange = {
  purpose: 'verdict',
  backend: 'api',
  request: { model: 'auto:smart', messages: [{ role: 'system', content: 'Rules' }, { role: 'user', content: 'Hello' }], temperature: 0 },
  reply: '{"flagged":true}',
  reasoning: null,
  answeredBy: 'gpt-oss-120b',
  error: null,
  durationMs: 1240,
};

it('indents a JSON reply and leaves any other untouched', () => {
  expect(readableReply('{"flagged":true}')).toBe('{\n  "flagged": true\n}');
  expect(readableReply('```json {"flagged":true} ```')).toBe('```json {"flagged":true} ```');
});

it('separates the instructions, the conversation and the settings', () => {
  expect(splitRequest(EXCHANGE.request)).toEqual({ model: 'auto:smart', instructions: 'Rules', conversation: 'Hello', settings: { temperature: 0 } });
});

it('names the model a router picked, and only then', () => {
  expect(exchangeSummary(EXCHANGE)).toBe('auto:smart (answered by gpt-oss-120b) · API · 1.2 s');
  expect(exchangeSummary({ ...EXCHANGE, answeredBy: null, backend: 'ollama' })).toBe('auto:smart · Ollama · 1.2 s');
});
