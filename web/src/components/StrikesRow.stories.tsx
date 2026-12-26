import { fn } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { DEFAULT_STRIKE_LIMITS } from '@/lib/strikeLimits';
import { StrikesRow } from './StrikesRow';

const meta = {
  title: 'Components/StrikesRow',
  component: StrikesRow,
  args: { messageStrikes: 0, callStrikes: 0, unansweredCalls: 0, limits: DEFAULT_STRIKE_LIMITS, effect: 'blocks', resetting: false, onReset: fn() },
} satisfies Meta<typeof StrikesRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const None: Story = {};

export const Some: Story = { args: { messageStrikes: 2, callStrikes: 1, unansweredCalls: 1 } };

export const NeverExpire: Story = { args: { messageStrikes: 1, limits: { ...DEFAULT_STRIKE_LIMITS, decayMs: 0 } } };

export const NoAutomaticBlock: Story = { args: { messageStrikes: 4, effect: 'none' } };

export const Blocked: Story = { args: { messageStrikes: 3, effect: 'blocked' } };

export const Unmoderated: Story = { args: { messageStrikes: 1, effect: 'unmoderated' } };
