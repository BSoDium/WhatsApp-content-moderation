import { fn } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { RowAction } from './RowAction';

const meta = {
  title: 'Components/RowAction',
  component: RowAction,
  decorators: [
    (Story) => (
      <div className="flex w-fit gap-2 rounded-2xl bg-group p-4">
        <Story />
      </div>
    ),
  ],
  args: { children: 'History', onClick: fn() },
} satisfies Meta<typeof RowAction>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Disabled: Story = { args: { disabled: true } };

export const SideBySide: Story = {
  render: (args) => (
    <>
      <RowAction {...args}>History</RowAction>
      <RowAction {...args}>Block</RowAction>
      <RowAction {...args}>Unblock</RowAction>
    </>
  ),
};
