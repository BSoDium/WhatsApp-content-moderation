import { expect, it } from 'vitest';
import { answerFields, exchangeSummary, splitRequest } from './modelExchange';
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

it('reads a JSON reply out in plain words', () => {
  expect(answerFields('{"01_is_mutual_banter":false,"02_reason":"a demand","03_category":null}')).toEqual([
    { name: 'Is mutual banter', value: 'No' },
    { name: 'Reason', value: 'a demand' },
    { name: 'Category', value: 'None' },
  ]);
});

it('leaves any other reply to be shown as it is', () => {
  expect(answerFields('```json {"flagged":true} ```')).toBeNull();
  expect(answerFields('[1]')).toBeNull();
});

it('separates the instructions, the conversation and the settings', () => {
  expect(splitRequest(EXCHANGE.request)).toEqual({ model: 'auto:smart', instructions: 'Rules', conversation: 'Hello', settings: { temperature: 0 } });
});

it('names the model a router picked, and only then', () => {
  expect(exchangeSummary(EXCHANGE)).toBe('auto:smart (answered by gpt-oss-120b) · API · 1.2 s');
  expect(exchangeSummary({ ...EXCHANGE, answeredBy: null, backend: 'ollama' })).toBe('auto:smart · Ollama · 1.2 s');
});
