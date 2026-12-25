import { fn } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { DurationInput } from './DurationInput';

const HOUR_MS = 60 * 60 * 1000;

const meta = {
  title: 'Components/DurationInput',
  component: DurationInput,
  args: { label: 'Block length', ms: 24 * HOUR_MS, onEdit: fn(), onCommit: fn(async () => true) },
} satisfies Meta<typeof DurationInput>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Hours: Story = {};

export const Days: Story = { args: { ms: 7 * 24 * HOUR_MS } };

export const Never: Story = { args: { ms: 0 } };

export const Invalid: Story = { args: { invalid: true } };
