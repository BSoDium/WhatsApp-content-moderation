import { fn } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { BlockButton } from './BlockButton';

const meta = {
  title: 'Components/BlockButton',
  component: BlockButton,
  decorators: [
    (Story) => (
      <div className="@container max-w-2xl">
        <div className="flex w-fit rounded-2xl bg-group p-4">
          <Story />
        </div>
      </div>
    ),
  ],
  args: { contactName: 'Alice Moreau', onBlock: fn(async () => {}) },
} satisfies Meta<typeof BlockButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Blocking: Story = { args: { onBlock: fn(() => new Promise<void>(() => {})) } };
