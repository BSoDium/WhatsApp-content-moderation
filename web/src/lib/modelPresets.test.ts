import { describe, expect, it } from 'vitest';
import { isUnsuited, newestOf, noteOn } from './modelGuide';
import { presetsFrom } from './modelPresets';

const chainsFrom = (offered: string[]) => Object.fromEntries(presetsFrom(offered).map(({ id, models }) => [id, models]));

describe('presetsFrom', () => {
  it('only uses what the service offers, and ends with auto', () => {
    expect(chainsFrom(['auto', 'gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gpt-oss-120b', 'gpt-oss-20b', 'qwen3.8-27b'])).toEqual({
      balanced: ['gpt-oss-120b', 'qwen3.8-27b', 'gemini-3.5-flash-lite', 'auto'],
      strongest: ['gemini-3.5-flash', 'gpt-oss-120b', 'qwen3.8-27b', 'auto'],
      saver: ['gpt-oss-20b', 'gemini-3.5-flash-lite', 'qwen3.8-27b', 'gpt-oss-120b', 'auto'],
    });
  });

  it('keeps the full names of a service that puts the maker in front', () => {
    expect(chainsFrom(['openai/gpt-oss-120b', 'openai/gpt-oss-120b:free', 'qwen/qwen3.8-27b']).balanced).toEqual(['openai/gpt-oss-120b:free', 'qwen/qwen3.8-27b']);
  });

  it('offers nothing for a service with too few known models', () => {
    expect(presetsFrom(['auto', 'gpt-oss-120b', 'my-own-model'])).toEqual([]);
    expect(presetsFrom([])).toEqual([]);
  });

  it('leaves out a preset that is the same list as another', () => {
    expect(presetsFrom(['gpt-oss-120b', 'qwen3.8-27b']).map(({ id }) => id)).toEqual(['balanced', 'saver']);
  });
});

describe('model guide', () => {
  it('takes the newest version', () => {
    expect(newestOf('geminiFlash', ['gemini-3.5-flash', 'gemini-3.8-flash', 'gemini-3.8-flash-tts', 'gemini-3.8-flash-lite'])).toBe('gemini-3.8-flash');
    expect(newestOf('claudeHaiku', ['claude-haiku-4-5', 'anthropic/claude-haiku-5.5'])).toBe('anthropic/claude-haiku-5.5');
  });

  it('knows models that do something else by their name', () => {
    expect(['whisper-large-v3', 'gemini-3.8-flash-tts', 'meta-llama/llama-guard-4-12b', 'tencent/hunyuan-ocr'].every(isUnsuited)).toBe(true);
    expect(['gpt-oss-120b', 'gpt-oss-safeguard-20b', 'olive-7b', 'auto'].some(isUnsuited)).toBe(false);
  });

  it('warns about very small models, and says nothing about unknown ones', () => {
    expect(noteOn('qwen3.5-9b')).toMatch(/Very small/);
    expect(noteOn('gemma-4-26b')).toBeUndefined();
    expect(noteOn('some-model')).toBeUndefined();
  });
});
