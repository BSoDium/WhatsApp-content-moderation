import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { FIXTURE_AUDIT_LOG, FIXTURE_AUDIT_LOG_LONG, FIXTURE_FEEDBACK_UNDONE, FIXTURE_CONTACTS, FIXTURE_STATS } from '@/lib/fixtures';
import { withMockApi, type MockRoute } from '../../.storybook/withMockApi';
import { ActivityPanel } from './ActivityPanel';

function activityRoutes(): MockRoute[] {
  return [{ match: /^\/api\/audit-log/, body: { entries: FIXTURE_AUDIT_LOG, nextBefore: null } }];
}

const meta = {
  title: 'Components/ActivityPanel',
  component: ActivityPanel,
  args: {
    isDesktop: false,
    initialContactId: null,
    contacts: FIXTURE_CONTACTS,
    stats: FIXTURE_STATS,
    statsError: null,
    onRefreshStats: fn(),
  },
  decorators: [withMockApi(activityRoutes())],
} satisfies Meta<typeof ActivityPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithFeedback: Story = {
  decorators: [
    withMockApi([
      {
        match: /^\/api\/audit-log/,
        body: { entries: FIXTURE_AUDIT_LOG.map((entry) => (entry.id === 5 ? { ...entry, feedback: FIXTURE_FEEDBACK_UNDONE } : entry)), nextBefore: null },
      },
    ]),
  ],
};

// Names, badges and model names at their longest, and feedback in each state.
export const LongContent: Story = {
  decorators: [withMockApi([{ match: /^\/api\/audit-log/, body: { entries: FIXTURE_AUDIT_LOG_LONG, nextBefore: null } }])],
};

export const Empty: Story = {
  decorators: [withMockApi([{ match: /^\/api\/audit-log/, body: { entries: [], nextBefore: null } }])],
};

export const LoadFailed: Story = {
  decorators: [withMockApi([{ match: /^\/api\/audit-log/, status: 500, body: { error: 'Internal error' } }])],
};
