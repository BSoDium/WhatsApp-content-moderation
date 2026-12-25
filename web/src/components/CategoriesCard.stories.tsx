import type { Meta, StoryObj } from '@storybook/react-vite';
import { CategoriesCard } from './CategoriesCard';

const meta = {
  title: 'Components/CategoriesCard',
  component: CategoriesCard,
  decorators: [
    (Story, { parameters }) => (
      <div className={parameters.wide ? 'w-3xl' : 'max-w-lg'}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof CategoriesCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SpellingsMerged: Story = {
  args: {
    byCategory: [
      { category: 'harassment', count: 96 },
      { category: 'unwanted_contact', count: 73 },
      { category: 'guilt-tripping', count: 9 },
      { category: 'insult', count: 6 },
      { category: 'guilt_tripping', count: 2 },
    ],
  },
};

export const ManyCategories: Story = {
  args: { byCategory: ['harassment', 'unwanted_contact', 'spam', 'scam', 'insult', 'threat'].map((category, index) => ({ category, count: 1200 - index * 190 })) },
};

export const WideCard: Story = {
  args: SpellingsMerged.args,
  parameters: { wide: true },
};

export const TwoCategoriesWide: Story = {
  args: { byCategory: [{ category: 'spam', count: 8 }, { category: 'scam', count: 3 }] },
  parameters: { wide: true },
};

export const OneCategory: Story = {
  args: { byCategory: [{ category: 'spam', count: 3 }] },
};

export const Empty: Story = {
  args: { byCategory: [] },
};

export const Loading: Story = {
  args: { byCategory: null },
};
