import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ModelPicker } from './ModelPicker';

const meta = {
  title: 'Components/ModelPicker',
  component: ModelPicker,
  args: {
    value: 'auto:smart',
    label: 'API model',
    models: [
      { name: 'auto', sizeBytes: null },
      { name: 'openai/gpt-oss-120b', sizeBytes: null },
    ],
    onChange: () => {},
  },
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    return <ModelPicker {...args} value={value} onChange={setValue} />;
  },
} satisfies Meta<typeof ModelPicker>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Empty: Story = {
  args: { value: '', models: [] },
};
