import { fn } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { SaveButton } from './SaveButton';

const meta = {
  title: 'Components/SaveButton',
  component: SaveButton,
  args: { state: 'idle', canSave: true, onClick: fn() },
} satisfies Meta<typeof SaveButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const NothingToSave: Story = { args: { canSave: false } };

export const Saving: Story = { args: { state: 'saving' } };

export const Saved: Story = { args: { state: 'saved', canSave: false } };

export const Failed: Story = { args: { state: 'error' } };
