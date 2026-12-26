import { useState } from 'react';
import { userEvent, within } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { GlassSelect } from './GlassSelect';

const meta = {
  title: 'Components/GlassSelect',
  component: GlassSelect,
  args: {
    label: 'Unit',
    value: 'hours',
    options: ['seconds', 'minutes', 'hours', 'days'].map((name) => ({ value: name, label: name })),
    align: 'start',
    onValueChange: () => {},
  },
  render: function Stateful(args) {
    const [value, setValue] = useState(args.value);
    return <GlassSelect {...args} value={value} onValueChange={setValue} />;
  },
} satisfies Meta<typeof GlassSelect>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Closed: Story = {};

export const Open: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('combobox'));
  },
};

export const WithDetails: Story = {
  args: {
    label: 'Local model',
    value: 'llama3.2:3b',
    options: [
      { value: 'llama3.2:3b', label: 'llama3.2:3b', detail: '1.9 GB' },
      { value: 'gemma2:9b', label: 'gemma2:9b', detail: 'Not installed' },
    ],
  },
  play: Open.play,
};

export const Disabled: Story = { args: { disabled: true } };
