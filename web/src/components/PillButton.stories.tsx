import { fn } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { PillButton } from './PillButton';

const meta = {
  title: 'Components/PillButton',
  component: PillButton,
  args: { children: 'Retry', onClick: fn() },
} satisfies Meta<typeof PillButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Disabled: Story = { args: { disabled: true } };
