import { describe, expect, it } from 'vitest';
import { DEMO_SETTINGS } from '@/demo/settings';
import type { Setting } from './types';
import { layOutSettings, outlineSettings } from './settingsLayout';

function keysAt(level: 'settings' | 'more', settings: Setting[]): string[] {
  return layOutSettings(settings)
    .flat()
    .flatMap((group) => group[level].map(({ key }) => key));
}

function withValues(values: Record<string, string>) {
  return DEMO_SETTINGS.map((setting) => ({ ...setting, value: values[setting.key] ?? setting.value }));
}

describe('layOutSettings', () => {
  it('shows every setting exactly once when all of them have an effect', () => {
    const settings = withValues({ LLM_PROVIDER: 'openai', BLOCK_BACKOFF: '1' });
    const expected = settings.map(({ key }) => key).filter((key) => key !== 'BLOCK_DURATION_MS');
    expect([...keysAt('settings', settings), ...keysAt('more', settings)].sort()).toEqual(expected.sort());
  });

  it('has a place for every known setting', () => {
    expect(layOutSettings(DEMO_SETTINGS).flat().map(({ title }) => title)).not.toContain('Other');
  });

  it('keeps an unknown setting reachable', () => {
    const unknown = { ...DEMO_SETTINGS[0], key: 'NEW_SETTING' };
    expect(keysAt('settings', [...DEMO_SETTINGS, unknown])).toContain('NEW_SETTING');
  });

  it('leads with the model that does the work', () => {
    const local = withValues({ LLM_PROVIDER: 'ollama' });
    expect(keysAt('settings', local)).toContain('OLLAMA_MODEL');
    expect(keysAt('more', local)).not.toContain('OLLAMA_MODEL');
    const api = withValues({ LLM_PROVIDER: 'openai' });
    expect(keysAt('settings', api)).toContain('LLM_MODEL');
    expect(keysAt('settings', api)).not.toContain('OLLAMA_MODEL');
    expect(keysAt('more', api)).toContain('OLLAMA_MODEL');
  });

  it('offers the block length that applies', () => {
    expect(keysAt('settings', withValues({ BLOCK_BACKOFF: '0' }))).toContain('BLOCK_DURATION_MS');
    const growing = keysAt('settings', withValues({ BLOCK_BACKOFF: '1' }));
    expect(growing).toContain('BLOCK_BACKOFF_BASE_MS');
    expect(growing).not.toContain('BLOCK_DURATION_MS');
  });
});

describe('outlineSettings', () => {
  it('has as many groups and rows as the page with its default settings', () => {
    const rows = layOutSettings(withValues({ LLM_PROVIDER: 'ollama', BLOCK_BACKOFF: '0' })).map((groups) => groups.map(({ settings, more }) => settings.length + Math.min(more.length, 1)));
    expect(outlineSettings()).toEqual(rows);
  });
});
