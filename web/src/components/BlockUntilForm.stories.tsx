import { fn } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { BlockUntilForm } from './BlockUntilForm';

const meta = {
  title: 'Components/BlockUntilForm',
  component: BlockUntilForm,
  decorators: [
    (Story) => (
      <div className="max-w-72">
        <Story />
      </div>
    ),
  ],
  args: { submitLabel: 'Block', onSubmit: fn() },
} satisfies Meta<typeof BlockUntilForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const TomorrowMorning: Story = {};

export const InThePast: Story = {
  args: { currentEnd: new Date(2026, 0, 1, 9).getTime() },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Block' }));
  },
};
