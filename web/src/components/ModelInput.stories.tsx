import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ModelInput } from './ModelInput';

const meta = {
  title: 'Components/ModelInput',
  component: ModelInput,
  args: {
    value: 'auto:smart',
    label: 'API model',
    models: [
      { name: 'auto', sizeBytes: null },
      { name: 'openai/gpt-oss-120b', sizeBytes: null },
    ],
    onChange: () => {},
    onCommit: () => {},
  },
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    return <ModelInput {...args} value={value} onChange={setValue} />;
  },
} satisfies Meta<typeof ModelInput>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const InheritsClassifier: Story = {
  args: { value: '', label: 'Warning model', placeholder: 'Same as classifier' },
};
