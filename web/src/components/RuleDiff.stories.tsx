import type { Meta, StoryObj } from '@storybook/react-vite';
import { RuleDiff } from './RuleDiff';

const SAVED = 'Flag insults.\nFlag a message when the contact asks me for money.\n\nLeave alone banter between friends.';

const meta = {
  title: 'Components/RuleDiff',
  component: RuleDiff,
  args: { saved: SAVED, suggested: `${SAVED}\nLeave alone a contact paying me back.` },
} satisfies Meta<typeof RuleDiff>;

export default meta;
type Story = StoryObj<typeof meta>;

export const LineAdded: Story = {};

export const LineDropped: Story = {
  args: { suggested: 'Flag insults.\nFlag a message when the contact asks me for money, a loan or a gift card.' },
};

export const Resolving: Story = {
  args: { resolving: true },
};

export const NothingSavedYet: Story = {
  args: { saved: '' },
};

export const SameLinesReordered: Story = {
  args: { suggested: SAVED.split('\n').reverse().join('\n') },
};

export const VeryLong: Story = {
  args: { suggested: Array.from({ length: 40 }, (_, i) => `Flag a message when the contact asks me for favour number ${i + 1}.`).join('\n') },
};
