import { fn } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { FIXTURE_CONTACTS } from '@/lib/fixtures';
import { DEFAULT_STRIKE_LIMITS } from '@/lib/strikeLimits';
import type { VirtualRow } from '@/lib/virtualRows';
import { ContactColumn } from './ContactColumn';
import { ContactRow, ROW_HEIGHT_REM } from './ContactRow';

const meta = {
  title: 'Components/ContactColumn',
  component: ContactColumn,
  args: {
    title: 'Other contacts',
    emptyText: 'Everyone is moderated.',
    loading: false,
    contentKey: 'loaded',
    rows: FIXTURE_CONTACTS.map((contact) => ({ key: contact.id, heightRem: ROW_HEIGHT_REM })),
    renderRow: ({ key }: VirtualRow) => {
      const index = FIXTURE_CONTACTS.findIndex((contact) => contact.id === key);
      return (
        <ContactRow
          key={key}
          contact={FIXTURE_CONTACTS[index]}
          monitored={false}
          entry={undefined}
          strikeLimits={DEFAULT_STRIKE_LIMITS}
          selected={false}
          index={index}
          count={FIXTURE_CONTACTS.length}
          onSelect={fn()}
          onToggle={fn(async () => {})}
          onViewHistory={fn()}
          onBlock={fn(async () => {})}
          onUnblock={fn(async () => {})}
        />
      );
    },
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

export const Empty: Story = { args: { rows: [] } };

export const Loading: Story = { args: { rows: [], loading: true } };
