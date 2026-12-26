import type { Meta, StoryObj } from '@storybook/react-vite';
import { CategoryDonut } from './CategoryDonut';
import { topCategories } from '@/lib/topCategories';

const SLICES = topCategories(
  [
    { category: 'harassment', count: 96 },
    { category: 'unwanted_contact', count: 73 },
    { category: 'guilt-tripping', count: 11 },
    { category: 'insult', count: 6 },
  ],
  4,
);

const meta = {
  title: 'Components/CategoryDonut',
  component: CategoryDonut,
  args: { slices: SLICES, highlighted: null, onHighlight: () => {} },
} satisfies Meta<typeof CategoryDonut>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Total: Story = {};

export const Highlighted: Story = {
  args: { highlighted: 1 },
};

export const Empty: Story = {
  args: { slices: [] },
};

export const Loading: Story = {
  args: { slices: null },
};
