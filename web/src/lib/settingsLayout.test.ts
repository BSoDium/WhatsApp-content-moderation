import { describe, expect, it } from 'vitest';
import { DEMO_SETTINGS } from '@/demo/settings';
import { layOutSettings, type SettingsGroup } from './settingsLayout';

function keysOf(columns: SettingsGroup[][]): string[] {
  return columns.flat().flatMap(({ settings }) => settings.map(({ key }) => key));
}

function withValues(values: Record<string, string>) {
  return DEMO_SETTINGS.map((setting) => ({ ...setting, value: values[setting.key] ?? setting.value }));
}

describe('layOutSettings', () => {
  it('shows every setting exactly once when all of them have an effect', () => {
    const settings = withValues({ LLM_PROVIDER: 'openai', BLOCK_BACKOFF: '1' });
    const { main, advanced } = layOutSettings(settings);
    const expected = settings.map(({ key }) => key).filter((key) => key !== 'BLOCK_DURATION_MS');
    expect([...keysOf(main), ...keysOf(advanced)].sort()).toEqual(expected.sort());
  });

  it('has a place for every known setting', () => {
    const { advanced } = layOutSettings(DEMO_SETTINGS);
    expect(advanced.flat().map(({ title }) => title)).not.toContain('Other');
  });

  it('keeps an unknown setting reachable', () => {
    const unknown = { ...DEMO_SETTINGS[0], key: 'NEW_SETTING' };
    expect(keysOf(layOutSettings([...DEMO_SETTINGS, unknown]).advanced)).toContain('NEW_SETTING');
  });

  it('leads with the model that does the work', () => {
    const local = layOutSettings(withValues({ LLM_PROVIDER: 'ollama' }));
    expect(keysOf(local.main)).toContain('OLLAMA_MODEL');
    expect(keysOf(local.advanced)).not.toContain('OLLAMA_MODEL');
    const api = layOutSettings(withValues({ LLM_PROVIDER: 'openai' }));
    expect(keysOf(api.main)).toContain('LLM_MODEL');
    expect(keysOf(api.main)).not.toContain('OLLAMA_MODEL');
    expect(keysOf(api.advanced)).toContain('OLLAMA_MODEL');
  });

  it('offers the block length that applies', () => {
    expect(keysOf(layOutSettings(withValues({ BLOCK_BACKOFF: '0' })).main)).toContain('BLOCK_DURATION_MS');
    const growing = keysOf(layOutSettings(withValues({ BLOCK_BACKOFF: '1' })).main);
    expect(growing).toContain('BLOCK_BACKOFF_BASE_MS');
    expect(growing).not.toContain('BLOCK_DURATION_MS');
  });
});
