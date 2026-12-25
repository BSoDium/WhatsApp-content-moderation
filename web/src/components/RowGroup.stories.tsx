import type { Meta, StoryObj } from '@storybook/react-vite';
import { RowGroup } from './RowGroup';
import { SettingRow } from './SettingRow';

const meta = {
  title: 'Components/RowGroup',
  component: RowGroup,
  args: {
    title: 'Calls',
    children: [
      <SettingRow key="allowed" title="Unanswered calls allowed" description="More calls than this count as a nuisance." control="2" />,
      <SettingRow key="strikes" title="Call strikes before a block" control="3" />,
    ],
  },
} satisfies Meta<typeof RowGroup>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Empty: Story = { args: { children: [] } };
