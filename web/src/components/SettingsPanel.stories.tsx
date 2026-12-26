import type { Meta, StoryObj } from '@storybook/react-vite';
import { FIXTURE_SETTINGS } from '@/lib/fixtures';
import { withMockApi, type MockRoute } from '../../.storybook/withMockApi';
import { PUSH_ROUTES, withMockPush } from '../../.storybook/withMockPush';
import { SettingsPanel } from './SettingsPanel';

// POST /api/settings/:key mutates this so a save is reflected by the
// following GET /api/settings — SettingsPanel refetches the whole list
// after every save rather than trusting its own optimistic write.
const INSTALLED_MODELS = [
  { name: 'llama3.2:3b', sizeBytes: 2019393189 },
  { name: 'qwen2.5:7b', sizeBytes: 4683087332 },
];

function settingsRoutes(initial = FIXTURE_SETTINGS, models: object = { body: { models: INSTALLED_MODELS } }): MockRoute[] {
  let settings = initial;
  return [
    ...PUSH_ROUTES,
    { match: '/api/ollama/models', ...(models as object) },
    {
      method: 'POST',
      match: '/api/llm/model-chain',
      bodyFn: (_path, init) => {
        const { models } = JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as { models: string[] };
        const values: Record<string, string> = { LLM_MODEL: models[0] ?? '', LLM_BACKUP_MODELS: models.slice(1).join(', ') };
        settings = settings.map((setting) => (setting.key in values ? { ...setting, value: values[setting.key] } : setting));
        return {};
      },
    },
    { match: '/api/settings', bodyFn: () => settings },
    {
      method: 'POST',
      match: /^\/api\/settings\//,
      bodyFn: (path, init) => {
        const key = decodeURIComponent(path.slice('/api/settings/'.length));
        const { value } = JSON.parse(typeof init?.body === 'string' ? init.body : '{}');
        settings = settings.map((setting) => (setting.key === key ? { ...setting, value } : setting));
        return { ok: true };
      },
    },
  ];
}

const meta = {
  title: 'Components/SettingsPanel',
  component: SettingsPanel,
  args: {
    isDesktop: false,
  },
} satisfies Meta<typeof SettingsPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  decorators: [withMockApi(settingsRoutes())],
};

export const AlertsOnThisDevice: Story = {
  decorators: [withMockApi(settingsRoutes()), withMockPush({ subscribed: true })],
};

export const AlertsRefusedByServer: Story = {
  decorators: [
    withMockApi([{ method: 'POST', match: '/api/push/subscribe', status: 502, body: { error: "The push service didn't accept the test" } }, ...settingsRoutes()]),
    withMockPush(),
  ],
};

export const ShadowModeOn: Story = {
  decorators: [withMockApi(settingsRoutes(FIXTURE_SETTINGS.map((setting) => (setting.key === 'SHADOW_MODE' ? { ...setting, value: '1' } : setting))))],
};

export const LoadFailed: Story = {
  decorators: [withMockApi([{ match: '/api/settings', status: 500, body: { error: 'Settings store is locked' } }])],
};

export const WarningModelNotInstalled: Story = {
  decorators: [withMockApi(settingsRoutes(FIXTURE_SETTINGS.map((setting) => (setting.key === 'WARNING_MODEL' ? { ...setting, value: 'gemma2:9b' } : setting))))],
};

export const OllamaUnreachable: Story = {
  decorators: [withMockApi(settingsRoutes(FIXTURE_SETTINGS, { status: 502, body: { error: 'fetch failed' } }))],
};

const REMOTE_SETTINGS = FIXTURE_SETTINGS.map((setting) => {
  if (setting.key === 'LLM_PROVIDER') return { ...setting, value: 'openai' };
  if (setting.key === 'LLM_BASE_URL') return { ...setting, value: 'https://llm.example/v1' };
  if (setting.key === 'LLM_API_KEY') return { ...setting, value: '••••••••' };
  if (setting.key === 'LLM_MODEL') return { ...setting, value: 'openai/gpt-oss-120b' };
  if (setting.key === 'LLM_BACKUP_MODELS') return { ...setting, value: 'auto:smart, auto' };
  return setting;
});

export const RemoteProvider: Story = {
  decorators: [
    withMockApi([
      { match: '/api/llm/models', body: { models: [{ name: 'auto', sizeBytes: null }, { name: 'openai/gpt-oss-120b', sizeBytes: null }] } },
      ...settingsRoutes(REMOTE_SETTINGS),
    ]),
  ],
};

export const RemoteProviderRefusesKey: Story = {
  decorators: [withMockApi([{ match: '/api/llm/models', status: 502, body: { error: 'LLM provider returned 401: Invalid API key' } }, ...settingsRoutes(REMOTE_SETTINGS)])],
};

export const RemoteProviderWithoutModels: Story = {
  decorators: [withMockApi([{ match: '/api/llm/models', body: { models: [{ name: 'auto', sizeBytes: null }] } }, ...settingsRoutes(REMOTE_SETTINGS.map((setting) => (setting.key.startsWith('LLM_') && setting.key.includes('MODEL') ? { ...setting, value: '' } : setting)))])],
};

export const ModelsNotSaved: Story = {
  decorators: [withMockApi([{ method: 'POST', match: '/api/llm/model-chain', status: 500, body: { error: 'Settings store is locked' } }, ...settingsRoutes(REMOTE_SETTINGS)])],
};
