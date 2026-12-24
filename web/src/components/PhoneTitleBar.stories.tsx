import type { Meta, StoryObj } from '@storybook/react-vite';
import { PhoneTitleBar } from './PhoneTitleBar';

const LINES = Array.from({ length: 12 }, (_, i) => `Line ${i + 1} of the page underneath`);

const meta = {
  title: 'Components/PhoneTitleBar',
  component: PhoneTitleBar,
  args: { title: 'Moderation' },
  decorators: [
    (Story) => (
      <div className="relative h-60 max-w-sm overflow-y-auto" style={{ '--title': 1 } as React.CSSProperties}>
        <Story />
        {LINES.map((line) => (
          <p key={line} className="px-4 py-2">
            {line}
          </p>
        ))}
      </div>
    ),
  ],
} satisfies Meta<typeof PhoneTitleBar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const LongTitle: Story = { args: { title: 'A title that is far too long for the bar of a phone' } };
