import { fn } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { FIXTURE_CONTACTS } from '@/lib/fixtures';
import { DEFAULT_STRIKE_LIMITS } from '@/lib/strikeLimits';
import { ContactColumn } from './ContactColumn';
import { ContactRow } from './ContactRow';

const meta = {
  title: 'Components/ContactColumn',
  component: ContactColumn,
  args: {
    title: 'Other contacts',
    count: FIXTURE_CONTACTS.length,
    emptyText: 'Everyone is moderated.',
    loading: false,
    contentKey: 'loaded',
    children: FIXTURE_CONTACTS.map((contact, index) => (
      <ContactRow
        key={contact.id}
        contact={contact}
        monitored={false}
        entry={undefined}
        strikeLimits={DEFAULT_STRIKE_LIMITS}
        selected={false}
        first={index === 0}
        last={index === FIXTURE_CONTACTS.length - 1}
        onSelect={fn()}
        onToggle={fn(async () => {})}
        onViewHistory={fn()}
        onBlock={fn(async () => {})}
        onUnblock={fn(async () => {})}
      />
    )),
  },
  decorators: [
    (Story) => (
      <div className="grid h-80 max-w-lg">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ContactColumn>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Empty: Story = { args: { count: 0, children: null } };

export const Loading: Story = { args: { count: 0, loading: true, children: null } };
