import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { FIXTURE_AUDIT_LOG, FIXTURE_FEEDBACK_UNDONE } from '@/lib/fixtures';
import type { AuditLogEntry, Feedback } from '@/lib/types';
import { FeedbackButtons } from './FeedbackButtons';

const [SHADOW_FLAGGED] = FIXTURE_AUDIT_LOG;
const REMOVED: AuditLogEntry = { ...SHADOW_FLAGGED, action: 'delete+warn' };
const PASSED: AuditLogEntry = { ...SHADOW_FLAGGED, action: 'none', flagged: false };

function given(kind: Feedback['kind'], note: string | null = null): Feedback {
  return { kind, note, createdAt: Date.now(), undo: null };
}

const meta = {
  title: 'Components/FeedbackButtons',
  component: FeedbackButtons,
  args: { entry: REMOVED, onGiveFeedback: async () => {}, onRemoveFeedback: async () => {} },
  render: function Stateful({ entry: initial }) {
    const [entry, setEntry] = useState(initial);
    return (
      <FeedbackButtons
        entry={entry}
        onGiveFeedback={async (_id, kind, note) => setEntry({ ...entry, feedback: kind === 'false_positive' && entry.action !== 'shadow' ? FIXTURE_FEEDBACK_UNDONE : given(kind, note) })}
        onRemoveFeedback={async () => setEntry({ ...entry, feedback: null })}
      />
    );
  },
} satisfies Meta<typeof FeedbackButtons>;

export default meta;
type Story = StoryObj<typeof meta>;

export const RemovedMessage: Story = {};

export const PassedMessage: Story = { args: { entry: PASSED } };

export const ShadowMode: Story = { args: { entry: SHADOW_FLAGGED } };

export const Agreed: Story = { args: { entry: { ...REMOVED, feedback: given('confirmed_flag') } } };

export const MarkedAsMissed: Story = { args: { entry: { ...PASSED, feedback: given('false_negative', 'Guilt-tripping') } } };

export const Restored: Story = { args: { entry: { ...REMOVED, feedback: FIXTURE_FEEDBACK_UNDONE } } };
