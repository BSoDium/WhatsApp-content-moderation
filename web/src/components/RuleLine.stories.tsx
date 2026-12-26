import type { Meta, StoryObj } from '@storybook/react-vite';
import { RuleLine } from './RuleLine';

const meta = {
  title: 'Components/RuleLine',
  component: RuleLine,
  args: { change: 'added', children: 'Flag a message when the contact asks me for money, a loan or a gift card.' },
} satisfies Meta<typeof RuleLine>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Added: Story = {};

export const Removed: Story = {
  args: { change: 'removed' },
};
