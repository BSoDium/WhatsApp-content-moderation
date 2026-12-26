import type { Meta, StoryObj } from '@storybook/react-vite';
import { StrikeDial } from './StrikeDial';

const meta = {
  title: 'Components/StrikeDial',
  component: StrikeDial,
  args: { count: 1, limit: 3 },
} satisfies Meta<typeof StrikeDial>;

export default meta;
type Story = StoryObj<typeof meta>;

export const First: Story = {};

export const Last: Story = { args: { count: 2 } };

export const AtLimit: Story = { args: { count: 3 } };

export const HighLimit: Story = { args: { count: 4, limit: 12 } };
