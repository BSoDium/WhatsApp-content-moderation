import { fn } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { FIXTURE_CONTACTS, FIXTURE_ROSTER } from '@/lib/fixtures';
import { DEFAULT_STRIKE_LIMITS } from '@/lib/strikeLimits';
import { ContactList } from './ContactList';

const meta = {
  title: 'Components/ContactList',
  component: ContactList,
  decorators: [
    (Story) => (
      <div className="h-[600px] max-w-md border border-border">
        <Story />
      </div>
    ),
  ],
  args: {
    strikeLimits: DEFAULT_STRIKE_LIMITS,
    initialLoadComplete: true,
    selectedId: null,
    isDesktop: true,
    scrollerRef: { current: null },
    stickyRef: { current: null },
    onSelect: fn(),
    onToggle: fn(async () => {}),
    onViewHistory: fn(),
    onBlock: fn(async () => {}),
    onUnblock: fn(async () => {}),
  },
} satisfies Meta<typeof ContactList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const MixedModeration: Story = {
  args: {
    contacts: FIXTURE_CONTACTS,
    roster: FIXTURE_ROSTER,
  },
};

export const NoneModerated: Story = {
  args: {
    contacts: FIXTURE_CONTACTS,
    roster: [],
  },
};

export const AllModerated: Story = {
  args: {
    contacts: FIXTURE_CONTACTS,
    roster: FIXTURE_CONTACTS.map((contact) => ({
      id: contact.id,
      name: contact.name,
      escalationEnabled: true,
      context: null,
      about: null,
      paused: false,
      strikeCount: 0,
      block: null,
      callNuisance: { unansweredCount: 0, strikeCount: 0, threshold: 2, thresholdOverride: null },
      blockBackoff: FIXTURE_ROSTER[0].blockBackoff,
    })),
  },
};

export const Empty: Story = {
  args: {
    contacts: [],
    roster: [],
  },
};

export const Loading: Story = {
  args: {
    contacts: [],
    roster: [],
    initialLoadComplete: false,
  },
};

export const Scrollable: Story = {
  args: {
    contacts: [...FIXTURE_CONTACTS, ...FIXTURE_CONTACTS.map((contact) => ({ ...contact, id: `${contact.id}-2`, isSelf: false }))],
    roster: FIXTURE_ROSTER,
  },
};

export const ThousandsOfContacts: Story = {
  args: {
    contacts: Array.from({ length: 5000 }, (_, i) => ({ ...FIXTURE_CONTACTS[0], id: `many-${i}`, name: `Contact ${i + 1}`, isSelf: false })),
    roster: [],
  },
};

export const Columns: Story = {
  args: {
    contacts: FIXTURE_CONTACTS,
    roster: FIXTURE_ROSTER,
    columns: true,
  },
  decorators: [
    (Story) => (
      <div className="flex h-[500px] w-[900px] flex-col">
        <Story />
      </div>
    ),
  ],
};
