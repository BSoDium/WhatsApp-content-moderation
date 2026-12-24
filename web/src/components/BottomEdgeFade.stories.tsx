import type { Meta, StoryObj } from '@storybook/react-vite';
import { BottomEdgeFade } from './BottomEdgeFade';

const ROWS = Array.from({ length: 8 }, (_, index) => `Contact ${index + 1}`);

const meta = {
  title: 'Components/BottomEdgeFade',
  component: BottomEdgeFade,
  globals: { viewport: { value: 'mobile1' } },
  args: { className: 'absolute' },
  decorators: [
    (Story) => (
      <div className="relative h-80 overflow-hidden">
        <ul className="divide-y divide-border rounded-2xl bg-group px-4">
          {ROWS.map((name) => (
            <li key={name} className="py-4">
              {name}
            </li>
          ))}
        </ul>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof BottomEdgeFade>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SolidSystemBar: Story = {};

export const DrawnBehindTheBar: Story = {
  decorators: [
    (Story) => (
      <div className="[--safe-bottom:24px]">
        <Story />
      </div>
    ),
  ],
};
