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
