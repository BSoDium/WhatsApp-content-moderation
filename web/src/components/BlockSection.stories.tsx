import { useState } from 'react';
import { fn } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { BlockSection } from './BlockSection';

const HOUR_MS = 60 * 60 * 1000;

const meta = {
  title: 'Components/BlockSection',
  component: BlockSection,
  decorators: [
    (Story) => (
      <div className="max-w-lg">
        <Story />
      </div>
    ),
  ],
  args: { block: null, automatic: true, canBlock: true, onBlock: fn(async () => {}), onUnblock: fn(async () => {}) },
} satisfies Meta<typeof BlockSection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NotBlocked: Story = {};

export const NeverAutomatic: Story = { args: { automatic: false } };

export const BlockedUntil: Story = { args: { block: { unblockAt: Date.now() + 20 * HOUR_MS } } };

export const BlockedWithoutEnd: Story = { args: { block: { unblockAt: null } } };

export const OwnAccount: Story = { args: { canBlock: false } };

export const Interactive: Story = {
  render: function Interactive(args) {
    const [block, setBlock] = useState(args.block);
    return <BlockSection {...args} block={block} onBlock={async (unblockAt) => setBlock({ unblockAt })} onUnblock={async () => setBlock(null)} />;
  },
};
