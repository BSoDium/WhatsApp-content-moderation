import type { Meta, StoryObj } from '@storybook/react-vite';
import { SuggestionNotice } from './SuggestionNotice';

const meta = {
  title: 'Components/SuggestionNotice',
  component: SuggestionNotice,
  decorators: [
    (Story) => (
      <div className="max-w-sm text-sm text-muted-foreground">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SuggestionNotice>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Unrated: Story = {
  args: { tone: 'unrated', title: 'No rated messages yet', detail: 'Rate a few in the activity list, then try again.' },
};

export const Fault: Story = {
  args: { tone: 'fault', title: 'No rule was written', detail: 'connect ECONNREFUSED 127.0.0.1:11434' },
};
