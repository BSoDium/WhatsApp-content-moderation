import type { Meta, StoryObj } from '@storybook/react-vite';
import { OverlayScrollArea } from './OverlayScrollArea';

const meta = {
  title: 'Components/OverlayScrollArea',
  component: OverlayScrollArea,
  args: {
    className: 'h-80 max-w-sm',
    contentClassName: 'flex flex-col gap-2',
    children: Array.from({ length: 20 }, (_, i) => (
      <div key={i} className="flex-none rounded-2xl bg-group p-4">
        Row {i + 1}
      </div>
    )),
  },
} satisfies Meta<typeof OverlayScrollArea>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
