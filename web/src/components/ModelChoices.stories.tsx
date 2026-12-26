import type { Meta, StoryObj } from '@storybook/react-vite';
import { ModelChoices } from './ModelChoices';

const meta = {
  title: 'Components/ModelChoices',
  component: ModelChoices,
  args: {
    chosen: ['gpt-oss-120b', 'auto:smart', 'auto'],
    list: { models: ['auto', 'gemini-3.5-flash-lite', 'gpt-oss-120b', 'qwen3.8-27b'].map((name) => ({ name, sizeBytes: null })), error: null, loading: false },
    saveFailed: false,
    onAdd: () => {},
    onRemove: () => {},
  },
  decorators: [
    (Story) => (
      <div className="flex h-96 max-w-sm flex-col rounded-3xl border bg-popover">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ModelChoices>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const NoList: Story = { args: { list: { models: null, error: 'LLM provider returned 404', loading: false } } };
