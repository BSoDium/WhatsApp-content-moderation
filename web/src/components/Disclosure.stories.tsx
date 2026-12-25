import type { Meta, StoryObj } from '@storybook/react-vite';
import { Disclosure } from './Disclosure';
import { RowGroup } from './RowGroup';
import { SettingRow } from './SettingRow';

const meta = {
  title: 'Components/Disclosure',
  component: Disclosure,
  decorators: [
    (Story) => (
      <RowGroup title="Calls">
        <SettingRow title="Unanswered calls allowed" description="More calls than this count as a nuisance." control="2" />
        <Story />
      </RowGroup>
    ),
  ],
  args: {
    title: 'More options',
    description: 'Call strikes, and the backup warning.',
    children: <SettingRow title="Call strikes before a block" description="Counted separately from message strikes." control="3" />,
  },
} satisfies Meta<typeof Disclosure>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Closed: Story = {};

export const NeedsALook: Story = { args: { attention: "Warning model: gemma2:9b isn't installed." } };
