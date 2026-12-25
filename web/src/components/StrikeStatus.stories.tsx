import type { Meta, StoryObj } from '@storybook/react-vite';
import { StrikeStatus } from './StrikeStatus';

const meta = {
  title: 'Components/StrikeStatus',
  component: StrikeStatus,
  args: { strikes: { kind: 'message', count: 1, limit: 3 }, blocks: true },
} satisfies Meta<typeof StrikeStatus>;

export default meta;
type Story = StoryObj<typeof meta>;

export const First: Story = {};

export const NextOneBlocks: Story = { args: { strikes: { kind: 'message', count: 2, limit: 3 } } };

export const Calls: Story = { args: { strikes: { kind: 'call', count: 1, limit: 3 } } };

export const UnblockedAtLimit: Story = { args: { strikes: { kind: 'message', count: 3, limit: 3 } } };

export const NeverBlocked: Story = { args: { blocks: false } };
