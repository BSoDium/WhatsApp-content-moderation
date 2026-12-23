import type { Meta, StoryObj } from '@storybook/react-vite';
import { SaveStatusIndicator } from './SaveStatusIndicator';

const meta = {
  title: 'Components/SaveStatusIndicator',
  component: SaveStatusIndicator,
  args: { status: 'idle' },
} satisfies Meta<typeof SaveStatusIndicator>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Idle: Story = {};

export const Saving: Story = { args: { status: 'saving' } };

export const Saved: Story = { args: { status: 'saved' } };
