import { useState } from 'react';
import { fn } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ModerationSwitch } from './ModerationSwitch';

const SAVE_MS = 600;

const meta = {
  title: 'Components/ModerationSwitch',
  component: ModerationSwitch,
  args: { label: 'Moderate Alice Moreau', checked: true, onCheckedChange: fn(async () => {}) },
} satisfies Meta<typeof ModerationSwitch>;

export default meta;
type Story = StoryObj<typeof meta>;

function SavingDemo(args: React.ComponentProps<typeof ModerationSwitch>) {
  const [checked, setChecked] = useState(false);
  return (
    <ModerationSwitch
      {...args}
      checked={checked}
      onCheckedChange={async (next) => {
        await new Promise((resolve) => setTimeout(resolve, SAVE_MS));
        setChecked(next);
      }}
    />
  );
}

export const On: Story = {};

export const Off: Story = { args: { checked: false } };

export const Disabled: Story = { args: { checked: false, disabled: true } };

export const Saving: Story = { render: (args) => <SavingDemo {...args} /> };

export const RefusedSave: Story = { args: { onCheckedChange: fn(() => new Promise<void>((resolve) => setTimeout(resolve, SAVE_MS))) } };
