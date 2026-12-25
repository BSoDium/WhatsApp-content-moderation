import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '@/components/ui/button';
import { FIXTURE_AUDIT_LOG, FIXTURE_FEEDBACK_UNDONE } from '@/lib/fixtures';
import type { AuditLogEntry, FeedbackUndo } from '@/lib/types';
import { MistakePopover } from './MistakePopover';

const REMOVED: AuditLogEntry = { ...FIXTURE_AUDIT_LOG[0], action: 'delete+warn' };
const PENDING: FeedbackUndo = { strikeReverted: true, messageRestored: 'pending', warningWithdrawn: 'pending', contactUnblocked: null, keepingStrike: 0 };

const meta = {
  title: 'Components/MistakePopover',
  component: MistakePopover,
  args: { entry: REMOVED, marked: false, trigger: <Button variant="outline">Open</Button>, onSubmit: async () => {}, onRemove: async () => {} },
} satisfies Meta<typeof MistakePopover>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Restore: Story = {};

export const Missed: Story = { args: { entry: { ...REMOVED, action: 'none', flagged: false } } };

export const AlreadyMarked: Story = {
  args: { marked: true, entry: { ...REMOVED, action: 'none', flagged: false, feedback: { kind: 'false_negative', note: 'Guilt-tripping', createdAt: Date.now(), undo: null } } },
};

export const Waiting: Story = { args: { marked: true, entry: { ...REMOVED, feedback: { ...FIXTURE_FEEDBACK_UNDONE, undo: PENDING } } } };

export const StrikeKept: Story = {
  args: { marked: true, entry: { ...REMOVED, feedback: { ...FIXTURE_FEEDBACK_UNDONE, undo: { strikeReverted: false, messageRestored: 'done', warningWithdrawn: null, contactUnblocked: null, keepingStrike: 2 } } } },
};

export const Refused: Story = {
  args: {
    onSubmit: async () => {
      throw new Error('Request failed (500)');
    },
  },
};
