import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { FIXTURE_STATS, FIXTURE_STATS_EMPTY } from '@/lib/fixtures';
import { OverviewStats } from './OverviewStats';

const meta = {
  title: 'Components/OverviewStats',
  component: OverviewStats,
  args: { stats: FIXTURE_STATS, error: null, onRetry: fn() },
  decorators: [
    (Story) => (
      <div className="max-w-lg">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof OverviewStats>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Empty: Story = { args: { stats: FIXTURE_STATS_EMPTY } };

export const Loading: Story = { args: { stats: null } };

export const Failed: Story = { args: { stats: null, error: 'Internal error' } };

export const RefreshFailed: Story = { args: { error: 'Internal error' } };
