import type { Meta, StoryObj } from '@storybook/react-vite';
import { numbersOf } from '@/lib/contact';
import { FIXTURE_AUDIT_LOG, FIXTURE_FEEDBACK_UNDONE, FIXTURE_CONTACTS, FIXTURE_ROSTER, FIXTURE_RULE_SUGGESTION, FIXTURE_SETTINGS, FIXTURE_STATS, FIXTURE_STATUS, FIXTURE_USER, FIXTURE_TRACE } from '@/lib/fixtures';
import type { RosterEntry } from '@/lib/types';
import { withMockApi, type MockRoute } from '../.storybook/withMockApi';
import { PUSH_ROUTES, withMockPush } from '../.storybook/withMockPush';
import App from './App';

const DEFAULT_BLOCK_BACKOFF_MAX_MS = 7 * 24 * 60 * 60 * 1000;
const OUTAGE_AGE_MS = 3 * 60 * 60 * 1000;

// Backs every endpoint the app calls on load or through user action, with
// enough statefulness (roster add/remove, settings/policy saves) that
// clicking around this story behaves like the real control panel instead of
// a static screenshot.
function controlDataRoutes(initialRoster: RosterEntry[]): MockRoute[] {
  let contacts = FIXTURE_CONTACTS;
  let roster = initialRoster;
  let settings = FIXTURE_SETTINGS;
  let policyText = 'Flag spam, scams, and harassment. Leave normal conversation alone.';

  return [
    { match: '/api/contacts', bodyFn: () => contacts },
    { match: '/api/roster', bodyFn: () => roster },
    {
      method: 'POST',
      match: '/api/roster',
      bodyFn: (_path, init) => {
        const { contactId } = JSON.parse(typeof init?.body === 'string' ? init.body : '{}');
        const contact = FIXTURE_CONTACTS.find((candidate) => candidate.id === contactId);
        if (contact && !roster.some((entry) => entry.id === contactId)) {
          roster = [
            ...roster,
            {
              id: contact.id,
              name: contact.name,
              escalationEnabled: true,
              context: null,
              about: null,
              paused: false,
              strikeCount: 0,
              block: null,
              callNuisance: { unansweredCount: 0, strikeCount: 0, threshold: 2, thresholdOverride: null },
              blockBackoff: { maxDurationMs: DEFAULT_BLOCK_BACKOFF_MAX_MS, maxDurationOverrideMs: null },
            },
          ];
        }
        return { ok: true };
      },
    },
    {
      method: 'POST',
      match: /^\/api\/contacts\/[^/]+\/(?:merge|separate)$/,
      bodyFn: (path, init) => {
        const [, , , id, action] = path.split('/').map(decodeURIComponent);
        const other = JSON.parse(typeof init?.body === 'string' ? init.body : '{}').contactId;
        const merges = action === 'merge';
        contacts = merges
          ? contacts.filter((contact) => contact.id !== other).map((contact) => (contact.id === id ? { ...contact, numbers: [...numbersOf(contact), other] } : contact))
          : [...contacts.map((contact) => (contact.id === id ? { ...contact, numbers: numbersOf(contact).filter((number) => number !== other) } : contact)), ...FIXTURE_CONTACTS.filter((contact) => contact.id === other)];
        return { numbers: contacts.filter((contact) => contact.id === id).flatMap(numbersOf) };
      },
    },
    {
      method: 'DELETE',
      match: /^\/api\/roster\/[^/]+$/,
      bodyFn: (path) => {
        const id = decodeURIComponent(path.slice('/api/roster/'.length));
        roster = roster.filter((entry) => entry.id !== id);
        return { ok: true };
      },
    },
    {
      method: 'POST',
      match: /^\/api\/roster\/[^/]+\/reset-strikes$/,
      bodyFn: (path) => {
        const id = decodeURIComponent(path.split('/')[3]);
        roster = roster.map((entry) => (entry.id === id ? { ...entry, strikeCount: 0, callNuisance: { ...entry.callNuisance, unansweredCount: 0, strikeCount: 0 } } : entry));
        return { message: 'Strikes reset.' };
      },
    },
    {
      method: 'POST',
      match: /^\/api\/roster\/[^/]+\/(?:block|unblock)$/,
      bodyFn: (path, init) => {
        const [, , , id, action] = path.split('/').map(decodeURIComponent);
        const block = action === 'block' ? { unblockAt: JSON.parse(typeof init?.body === 'string' ? init.body : '{}').unblockAt } : null;
        contacts = contacts.map((contact) => (contact.id === id ? { ...contact, block } : contact));
        roster = roster.map((entry) => (entry.id === id ? { ...entry, block } : entry));
        return { block };
      },
    },
    {
      method: 'POST',
      match: /^\/api\/roster\/[^/]+\/block-backoff-max$/,
      bodyFn: (path, init) => {
        const id = decodeURIComponent(path.split('/')[3]);
        const { maxDurationMs } = JSON.parse(typeof init?.body === 'string' ? init.body : '{}');
        roster = roster.map((entry) =>
          entry.id === id
            ? { ...entry, blockBackoff: { maxDurationMs: maxDurationMs ?? DEFAULT_BLOCK_BACKOFF_MAX_MS, maxDurationOverrideMs: maxDurationMs } }
            : entry,
        );
        return { blockBackoff: roster.find((entry) => entry.id === id)?.blockBackoff };
      },
    },
    { match: '/api/meta', body: { authRequired: true, user: FIXTURE_USER } },
    { match: '/api/status', body: FIXTURE_STATUS },
    { match: '/api/stats', body: FIXTURE_STATS },
    { match: '/api/ollama/models', body: { models: [{ name: 'llama3.2:3b', sizeBytes: 2019393189 }] } },
    { match: '/api/llm/models', body: { models: [{ name: 'auto', sizeBytes: null }, { name: 'gpt-oss-120b', sizeBytes: null }] } },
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
    { match: '/api/policy', bodyFn: () => ({ text: policyText }) },
    {
      method: 'POST',
      match: '/api/policy',
      bodyFn: (_path, init) => {
        ({ text: policyText } = JSON.parse(typeof init?.body === 'string' ? init.body : '{}'));
        return { text: policyText };
      },
    },
    { method: 'POST', match: /^\/api\/audit-log\/\d+\/feedback$/, body: { feedback: FIXTURE_FEEDBACK_UNDONE } },
    { method: 'DELETE', match: /^\/api\/audit-log\/\d+\/feedback$/, body: { feedback: null } },
    { match: '/api/rules/suggestion', body: { apiHost: null, estimate: null, suggestion: null } },
    { method: 'POST', match: '/api/rules/suggestion', body: { apiHost: null, estimate: null, suggestion: { scope: 'global', ...FIXTURE_RULE_SUGGESTION } } },
    { method: 'DELETE', match: '/api/rules/suggestion', body: { apiHost: null, estimate: null, suggestion: null } },
    ...PUSH_ROUTES,
    { match: /^\/api\/audit-log\/\d+\/trace$/, body: { exchanges: FIXTURE_TRACE } },
    { match: /^\/api\/audit-log/, body: { entries: FIXTURE_AUDIT_LOG, nextBefore: null } },
  ];
}

const meta = {
  title: 'Pages/App',
  component: App,
} satisfies Meta<typeof App>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  decorators: [withMockApi(controlDataRoutes(FIXTURE_ROSTER)), withMockPush()],
};

export const NoContactsModerated: Story = {
  decorators: [withMockApi(controlDataRoutes([]))],
};

export const WhatsAppLoggedOut: Story = {
  decorators: [
    withMockApi(
      controlDataRoutes(FIXTURE_ROSTER).map((route) =>
        route.match === '/api/status'
          ? { ...route, body: { ...FIXTURE_STATUS, whatsapp: { status: 'logged-out', since: Date.now(), statusCode: 401, outage: { kind: 'logged-out', since: Date.now() - OUTAGE_AGE_MS } } } }
          : route,
      ),
    ),
  ],
};

// authRequired: false swaps the signed-in user badge for the amber direct-connection one (DiagnosticsPopover).
export const OpenAccess: Story = {
  decorators: [
    withMockApi(controlDataRoutes(FIXTURE_ROSTER).map((route) => (route.match === '/api/meta' ? { ...route, body: { authRequired: false, user: null } } : route))),
  ],
};
