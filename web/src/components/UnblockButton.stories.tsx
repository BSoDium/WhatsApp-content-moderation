import { fn } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { UnblockButton } from './UnblockButton';

const meta = {
  title: 'Components/UnblockButton',
  component: UnblockButton,
  decorators: [
    (Story) => (
      <div className="flex w-fit rounded-2xl bg-group p-4">
        <Story />
      </div>
    ),
  ],
  args: { blockedUntil: Date.now() + 60 * 60 * 1000, contactName: 'Alice Moreau', onUnblock: fn(async () => {}) },
} satisfies Meta<typeof UnblockButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Blocked: Story = {};

export const NoEndDate: Story = { args: { blockedUntil: null } };

export const Unblocking: Story = { args: { onUnblock: fn(() => new Promise<void>(() => {})) } };
