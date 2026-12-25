import { fn } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ExpandButton } from './ExpandButton';

const meta = {
  title: 'Components/ExpandButton',
  component: ExpandButton,
  args: { onToggle: fn() },
} satisfies Meta<typeof ExpandButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Collapsed: Story = { args: { expanded: false } };

export const Expanded: Story = { args: { expanded: true } };
