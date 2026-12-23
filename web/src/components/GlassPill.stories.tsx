import type { Meta, StoryObj } from '@storybook/react-vite';
import { GlassPill } from './GlassPill';

const meta = {
  title: 'Components/GlassPill',
  component: GlassPill,
  args: { className: 'px-5 py-2.5 font-medium', children: 'Glass pill' },
} satisfies Meta<typeof GlassPill>;

export default meta;
type Story = StoryObj<typeof meta>;

export const OnPage: Story = {};

export const OverColour: Story = {
  args: { placement: 'floating' },
  decorators: [
    (Story) => (
      <div className="w-96 bg-linear-to-r from-emerald-500 via-amber-400 to-red-500 p-8">
        <Story />
      </div>
    ),
  ],
};
