import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ModelPresets } from './ModelPresets';

const meta = {
  title: 'Components/ModelPresets',
  component: ModelPresets,
  args: {
    models: ['gpt-oss-120b', 'qwen3.8-27b', 'gemini-3.5-flash-lite', 'auto'],
    offered: ['auto', 'gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gpt-oss-120b', 'gpt-oss-20b', 'qwen3.8-27b'],
    onChange: () => {},
  },
  decorators: [
    (Story) => (
      <div className="max-w-xl rounded-2xl bg-group px-4 py-3.5">
        <Story />
      </div>
    ),
  ],
  render: function Stateful(args) {
    const [models, setModels] = useState(args.models);
    return <ModelPresets {...args} models={models} onChange={setModels} />;
  },
} satisfies Meta<typeof ModelPresets>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Recommended: Story = {};

export const NothingChosen: Story = { args: { models: [] } };

export const YourOwn: Story = { args: { models: ['gemini-3.5-flash', 'auto'] } };
