import type { Meta, StoryObj } from '@storybook/react-vite';
import { FIXTURE_STATS, FIXTURE_STATS_EMPTY } from '@/lib/fixtures';
import { StatGrid } from './StatGrid';

const meta = {
  title: 'Components/StatGrid',
  component: StatGrid,
  decorators: [
    (Story) => (
      <div className="@container">
        <Story />
      </div>
    ),
  ],
  args: { stats: FIXTURE_STATS },
} satisfies Meta<typeof StatGrid>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Empty: Story = { args: { stats: FIXTURE_STATS_EMPTY } };

export const Loading: Story = { args: { stats: null } };
