import type { Meta, StoryObj } from '@storybook/react-vite';
import { STAT_TILES } from '@/lib/statTiles';
import { StatTile } from './StatTile';

const meta = {
  title: 'Components/StatTile',
  component: StatTile,
  decorators: [
    (Story) => (
      <div className="@container w-48">
        <dl>
          <Story />
        </dl>
      </div>
    ),
  ],
  args: { def: STAT_TILES.monitoredCount, value: 22 },
} satisfies Meta<typeof StatTile>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Highlight: Story = {};

export const Warning: Story = { args: { def: STAT_TILES.activeBlocks, value: 3 } };

export const Destructive: Story = { args: { def: STAT_TILES.totalClassifierErrors, value: 17 } };

export const Zero: Story = { args: { def: STAT_TILES.totalClassifierErrors, value: 0 } };

export const Loading: Story = { args: { value: null } };
