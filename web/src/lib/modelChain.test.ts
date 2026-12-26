import { describe, expect, it } from 'vitest';
import { DEMO_SETTINGS } from '@/demo/settings';
import { addModels, modelChainOf, moveModel, parseModelNames } from './modelChain';

function chainFor(first: string, backups: string): string[] {
  const values: Record<string, string> = { LLM_MODEL: first, LLM_BACKUP_MODELS: backups };
  return modelChainOf(DEMO_SETTINGS.map((setting) => ({ ...setting, value: values[setting.key] ?? setting.value })));
}

describe('modelChainOf', () => {
  it('puts the backups behind the first model', () => {
    expect(chainFor('a', 'b, c')).toEqual(['a', 'b', 'c']);
  });

  it('leaves out blanks and repeats', () => {
    expect(chainFor('', '')).toEqual([]);
    expect(chainFor('', 'b,,b , c')).toEqual(['b', 'c']);
  });
});

describe('parseModelNames', () => {
  it('splits a pasted list', () => {
    expect(parseModelNames(' gpt-oss-120b, qwen3.8-27b ,auto')).toEqual(['gpt-oss-120b', 'qwen3.8-27b', 'auto']);
  });
});

describe('addModels', () => {
  it('adds at the end, skipping what is there', () => {
    expect(addModels(['a'], ['b', 'a', 'c'])).toEqual(['a', 'b', 'c']);
  });

  it('keeps a closing auto last', () => {
    expect(addModels(['a', 'auto'], ['b'])).toEqual(['a', 'b', 'auto']);
  });

  it('leaves an auto that was moved up where it is', () => {
    expect(addModels(['auto', 'a'], ['b'])).toEqual(['auto', 'a', 'b']);
  });
});

describe('moveModel', () => {
  it('moves up and down', () => {
    expect(moveModel(['a', 'b', 'c'], 'c', -1)).toEqual(['a', 'c', 'b']);
    expect(moveModel(['a', 'b', 'c'], 'a', 1)).toEqual(['b', 'a', 'c']);
  });

  it('stays put at either end', () => {
    const chain = ['a', 'b'];
    expect(moveModel(chain, 'a', -1)).toBe(chain);
    expect(moveModel(chain, 'b', 1)).toBe(chain);
  });
});
