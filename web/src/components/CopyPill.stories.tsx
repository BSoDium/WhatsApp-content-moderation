import type { Meta, StoryObj } from '@storybook/react-vite';
import { CopyPill } from './CopyPill';

const meta = {
  title: 'Components/CopyPill',
  component: CopyPill,
  args: { text: 'TEST_ALLOW_SELF: "1"', label: 'Copy setting' },
} satisfies Meta<typeof CopyPill>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const TooLongForItsPlace: Story = {
  args: { text: 'docker compose pull && docker compose up -d --no-deps app' },
  decorators: [
    (Story) => (
      <div className="flex w-72">
        <Story />
      </div>
    ),
  ],
};
