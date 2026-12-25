import type { Meta, StoryObj } from '@storybook/react-vite';
import { UndoSummary } from './UndoSummary';

const DONE = { strikeReverted: true, messageRestored: 'done', warningWithdrawn: 'done', contactUnblocked: 'done', keepingStrike: 0 } as const;

const meta = {
  title: 'Components/UndoSummary',
  component: UndoSummary,
  args: { undo: DONE },
  decorators: [
    (Story) => (
      <div className="w-72 text-sm">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof UndoSummary>;

export default meta;
type Story = StoryObj<typeof meta>;

export const EverythingUndone: Story = {};

export const WaitingForWhatsApp: Story = { args: { undo: { ...DONE, messageRestored: 'pending', warningWithdrawn: 'pending', contactUnblocked: null } } };

export const Working: Story = { args: { working: true, undo: { ...DONE, messageRestored: 'pending', warningWithdrawn: 'pending', contactUnblocked: null } } };

export const StrikeKept: Story = { args: { undo: { strikeReverted: false, messageRestored: 'done', warningWithdrawn: null, contactUnblocked: null, keepingStrike: 2 } } };
