import { fn } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { PanelToolbar } from './PanelToolbar';

const meta = {
  title: 'Components/PanelToolbar',
  component: PanelToolbar,
  args: { onOpenPanel: fn(), floating: false },
} satisfies Meta<typeof PanelToolbar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Header: Story = {};

export const Floating: Story = {
  args: { floating: true },
  decorators: [
    (Story) => (
      <div className="relative isolate w-96 p-4">
        <ul className="space-y-2">
          {Array.from({ length: 6 }, (_, i) => (
            <li key={i} className="rounded-xl bg-emerald-500/20 px-3 py-2">
              Contact {i + 1}
            </li>
          ))}
        </ul>
        <div className="absolute inset-x-0 bottom-8 flex justify-center">
          <Story />
        </div>
      </div>
    ),
  ],
};
