import type { Meta, StoryObj } from '@storybook/react-vite';
import { FieldNote } from './FieldNote';

const meta = {
  title: 'Components/FieldNote',
  component: FieldNote,
  decorators: [
    (Story) => (
      <div className="max-w-md rounded-2xl bg-group p-4">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof FieldNote>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Failure: Story = { args: { tone: 'error', children: 'Must be at least 1.' } };

export const Caution: Story = { args: { tone: 'caution', children: 'No messages are being moderated.' } };
