import type { Meta, StoryObj } from '@storybook/react-vite';
import { PillSubtitle } from './PillSubtitle';

const meta = {
  title: 'Components/PillSubtitle',
  component: PillSubtitle,
  args: { collapsed: false, children: 'bramble-koi.ts.net', className: 'text-muted-foreground' },
  decorators: [
    (Story) => (
      <div className="w-max border border-dashed p-2 leading-tight">
        <span className="block text-sm font-medium">Camille Renard</span>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PillSubtitle>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Shown: Story = {};

export const Collapsed: Story = {
  args: { collapsed: true },
};
