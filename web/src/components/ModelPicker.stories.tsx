import { useState } from 'react';
import { userEvent, within } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { addModels } from '@/lib/modelChain';
import { ModelPicker } from './ModelPicker';

const HUNDREDS = Array.from({ length: 300 }, (_, i) => ({ name: `provider-${i % 12}/model-${i}`, sizeBytes: null }));

const meta = {
  title: 'Components/ModelPicker',
  component: ModelPicker,
  args: {
    chosen: ['gpt-oss-120b', 'auto'],
    list: { models: ['auto', 'gemini-3.5-flash-lite', 'gpt-oss-120b', 'qwen3.8-27b'].map((name) => ({ name, sizeBytes: null })), error: null, loading: false },
    saveFailed: false,
    onAdd: () => {},
    onRemove: () => {},
  },
  render: function Stateful(args) {
    const [chosen, setChosen] = useState(args.chosen);
    return (
      <div className="relative">
        <ModelPicker {...args} chosen={chosen} onAdd={(names) => setChosen(addModels(chosen, names))} onRemove={(name) => setChosen(chosen.filter((other) => other !== name))} />
      </div>
    );
  },
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: /^Add/ }));
  },
} satisfies Meta<typeof ModelPicker>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const FirstModel: Story = { args: { chosen: [] } };

export const Loading: Story = { args: { list: { models: null, error: null, loading: true } } };

export const NoList: Story = { args: { list: { models: null, error: 'LLM provider returned 404', loading: false } } };

export const Hundreds: Story = { args: { list: { models: HUNDREDS, error: null, loading: false } } };

export const SaveFailed: Story = { args: { saveFailed: true } };

export const TypedName: Story = {
  play: async (context) => {
    await meta.play(context);
    await userEvent.type(await within(document.body).findByRole('combobox'), 'auto:smart, my-model');
  },
};
