import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ModelList } from '@/lib/useInstalledModels';
import { ModelChain } from './ModelChain';

function offering(names: string[]): ModelList {
  return { models: names.map((name) => ({ name, sizeBytes: null })), error: null, loading: false };
}

const meta = {
  title: 'Components/ModelChain',
  component: ModelChain,
  args: {
    models: ['gpt-oss-120b', 'qwen3.8-27b', 'auto'],
    list: offering(['auto', 'gemini-3.5-flash-lite', 'gpt-oss-120b', 'qwen3.8-27b']),
    saveFailed: false,
    onChange: () => {},
  },
  decorators: [
    (Story) => (
      <div className="max-w-md rounded-2xl bg-group px-4 py-3.5">
        <Story />
      </div>
    ),
  ],
  render: function Stateful(args) {
    const [models, setModels] = useState(args.models);
    return <ModelChain {...args} models={models} onChange={setModels} />;
  },
} satisfies Meta<typeof ModelChain>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Several: Story = {};

export const One: Story = { args: { models: ['gpt-oss-120b'] } };

export const Empty: Story = { args: { models: [] } };

export const NotListed: Story = { args: { models: ['gpt-oss-120b', 'auto:smart'] } };

export const LongName: Story = { args: { models: ['accounts/some-provider/models/a-very-long-model-name-instruct-2512-preview', 'auto'] } };
