import type { Meta, StoryObj } from '@storybook/react-vite';
import { StrikeSteps } from './StrikeSteps';

const HOUR_MS = 60 * 60 * 1000;

const meta = {
  title: 'Components/StrikeSteps',
  component: StrikeSteps,
  args: { limit: 3, blockMs: 24 * HOUR_MS, blocksGrow: false },
} satisfies Meta<typeof StrikeSteps>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Three: Story = {};

export const BlockedAtOnce: Story = { args: { limit: 1 } };

export const Many: Story = { args: { limit: 10 } };

export const GrowingBlocks: Story = { args: { blockMs: 3 * HOUR_MS, blocksGrow: true } };
