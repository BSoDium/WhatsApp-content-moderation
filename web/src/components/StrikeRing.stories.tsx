import type { Meta, StoryObj } from '@storybook/react-vite';
import { MessageSquare, Phone } from 'lucide-react';
import { StrikeRing } from './StrikeRing';

const meta = {
  title: 'Components/StrikeRing',
  component: StrikeRing,
  args: { count: 1, limit: 3, icon: MessageSquare },
} satisfies Meta<typeof StrikeRing>;

export default meta;
type Story = StoryObj<typeof meta>;

export const None: Story = { args: { count: 0 } };

export const SomeStrikes: Story = {};

export const AtLimit: Story = { args: { count: 3 } };

export const SingleStrike: Story = { args: { count: 0, limit: 1 } };

export const HighLimit: Story = { args: { count: 4, limit: 12, icon: Phone } };
