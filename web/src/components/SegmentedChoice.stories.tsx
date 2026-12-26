import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { SegmentedChoice } from './SegmentedChoice';

const meta = {
  title: 'Components/SegmentedChoice',
  component: SegmentedChoice,
  args: {
    label: 'Where messages are checked',
    value: 'ollama',
    options: [
      { value: 'ollama', label: 'This machine' },
      { value: 'openai', label: 'Online service' },
    ],
    className: 'max-w-72',
    onValueChange: () => {},
  },
  render: function Stateful(args) {
    const [value, setValue] = useState(args.value);
    return <SegmentedChoice {...args} value={value} onValueChange={setValue} />;
  },
} satisfies Meta<typeof SegmentedChoice>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Second: Story = { args: { value: 'openai' } };

export const Disabled: Story = { args: { disabled: true } };
