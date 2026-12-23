import type { Meta, StoryObj } from '@storybook/react-vite';
import { Page } from './Page';

const meta = {
  title: 'Components/Page',
  component: Page,
  args: {
    label: 'Example',
    isDesktop: true,
    children: Array.from({ length: 12 }, (_, i) => (
      <div key={i} className="flex-none rounded-2xl bg-group p-4">
        Group {i + 1}
      </div>
    )),
  },
  decorators: [
    (Story) => (
      <div className="relative h-96 max-w-lg">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Page>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Scrollable: Story = {};
