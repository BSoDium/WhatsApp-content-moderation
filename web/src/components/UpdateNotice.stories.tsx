import type { Meta, StoryObj } from '@storybook/react-vite';
import { UpdateNotice } from './UpdateNotice';

const meta = {
  title: 'Components/UpdateNotice',
  component: UpdateNotice,
  decorators: [
    (Story) => (
      <div className="w-fit rounded-[1.25rem] border border-border py-1.5 text-sm font-medium">
        <Story />
      </div>
    ),
  ],
  args: { onUpdate: () => {}, onDismiss: () => {} },
} satisfies Meta<typeof UpdateNotice>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
