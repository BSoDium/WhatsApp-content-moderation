import { fn } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { withMockApi } from '../../.storybook/withMockApi';
import { FIXTURE_CONTACTS, FIXTURE_ROSTER } from '@/lib/fixtures';
import { DEFAULT_STRIKE_LIMITS } from '@/lib/strikeLimits';
import { ContactDetailPanel } from './ContactDetailPanel';

const meta = {
  title: 'Components/ContactDetailPanel',
  component: ContactDetailPanel,
  decorators: [
    (Story) => (
      <div className="h-[700px] max-w-lg border border-border">
        <Story />
      </div>
    ),
    withMockApi([{ match: '/api/rules/suggestion', body: { apiHost: null, estimate: null, suggestion: null } }]),
  ],
  args: {
    contacts: FIXTURE_CONTACTS,
    strikeLimits: DEFAULT_STRIKE_LIMITS,
    onClose: fn(),
    onToggleMonitor: fn(async () => {}),
    onRunCommand: fn(async () => undefined),
    onBlock: fn(async () => {}),
    onSetEscalation: fn(async () => {}),
    onSetContext: fn(async () => ({ ok: true as const, value: undefined })),
    onSetAbout: fn(async () => ({ ok: true as const, value: undefined })),
    onSetCallNuisanceThreshold: fn(async () => true),
    onSetBlockBackoffMax: fn(async () => true),
    onMerge: fn(async () => true),
    onSeparate: fn(async () => true),
    onViewHistory: fn(),
  },
} satisfies Meta<typeof ContactDetailPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Unmoderated: Story = {
  args: {
    contact: FIXTURE_CONTACTS[0],
    entry: undefined,
  },
};

export const Moderated: Story = {
  args: {
    contact: FIXTURE_CONTACTS[0],
    entry: FIXTURE_ROSTER[0],
  },
};

export const Blocked: Story = {
  args: {
    contact: FIXTURE_CONTACTS[1],
    entry: FIXTURE_ROSTER[1],
  },
};

export const BlockedWithoutEnd: Story = {
  args: {
    contact: FIXTURE_CONTACTS[1],
    entry: { ...FIXTURE_ROSTER[1], block: { unblockAt: null } },
  },
};

export const UnmoderatedWithLeftoverBlock: Story = {
  args: {
    contact: { ...FIXTURE_CONTACTS[0], strikeCount: 4, block: { unblockAt: Date.now() + 3_600_000 } },
    entry: undefined,
  },
};

export const Paused: Story = {
  args: {
    contact: FIXTURE_CONTACTS[0],
    entry: { ...FIXTURE_ROSTER[0], paused: true },
  },
};

export const SelfBlocked: Story = {
  args: {
    contact: FIXTURE_CONTACTS.find((contact) => contact.isSelf)!,
    entry: undefined,
  },
};

export const NoContactSelected: Story = {
  args: {
    contact: null,
    entry: undefined,
  },
};
