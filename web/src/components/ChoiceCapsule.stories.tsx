import { ChevronsUpDown } from 'lucide-react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { CHOICE_CAPSULE } from '@/lib/choiceCapsule';
import { ChoiceCapsule } from './ChoiceCapsule';

const meta = {
  title: 'Components/ChoiceCapsule',
  component: ChoiceCapsule,
  args: {
    className: 'w-44',
    children: (
      <button type="button" data-glass-skip="" className={CHOICE_CAPSULE}>
        All contacts
        <ChevronsUpDown className="size-3.5 stroke-[2.4] text-foreground/60" aria-hidden="true" />
      </button>
    ),
  },
} satisfies Meta<typeof ChoiceCapsule>;

export default meta;
type Story = StoryObj<typeof meta>;

export const OnThePage: Story = {};

export const OnACard: Story = {
  decorators: [(StoryComponent) => <div className="rounded-2xl bg-muted p-6"><StoryComponent /></div>],
};

export const Disabled: Story = { args: { disabled: true } };
