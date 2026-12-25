import { expect, test } from 'vitest';
import { sourceDetails, sourceLabel } from './modelSource';
import type { ModelSource } from './types';

const LOCAL: ModelSource = { backend: 'ollama', model: 'llama3.2:3b', answeredBy: 'llama3.2:3b', host: null, router: null, fallbackError: null };
const NAMED: ModelSource = { backend: 'api', model: 'gpt-oss-120b', answeredBy: 'openai/gpt-oss-120b:free', host: '127.0.0.1:3001', router: { name: 'FreeLLMAPI', provider: 'groq' }, fallbackError: null };

test('a model named in Settings is not repeated, only where it runs', () => {
  expect(sourceLabel(LOCAL)).toBe('Ollama');
  expect(sourceLabel(NAMED)).toBe('FreeLLMAPI');
  expect(sourceLabel({ ...NAMED, router: null })).toBe('API');
});

test('a model that the router picked is named', () => {
  expect(sourceLabel({ ...NAMED, model: 'auto' })).toBe('gpt-oss-120b');
  expect(sourceLabel({ ...NAMED, model: 'auto:smart', answeredBy: 'gemini-3.5-flash-lite' })).toBe('gemini-3.5-flash-lite');
});

test('a dated version of the named model is still that model', () => {
  expect(sourceLabel({ ...NAMED, router: null, model: 'gpt-4o', answeredBy: 'gpt-4o-2024-08-06' })).toBe('API');
});

test('an API that keeps the model to itself is only named by its service', () => {
  expect(sourceLabel({ ...NAMED, model: 'auto', answeredBy: null })).toBe('FreeLLMAPI');
});

test('a fallback says so', () => {
  expect(sourceLabel({ ...LOCAL, fallbackError: '429' })).toBe('Ollama fallback');
});

test('the details give the exact model, its provider and what was asked for', () => {
  expect(sourceDetails({ ...NAMED, model: 'auto' })).toEqual({
    model: 'openai/gpt-oss-120b:free',
    facts: [
      { label: 'Service', value: 'FreeLLMAPI' },
      { label: 'Provider', value: 'groq' },
      { label: 'Asked for', value: 'auto' },
    ],
  });
});
