import type { Meta, StoryObj } from '@storybook/react-vite';
import { FIXTURE_AUDIT_LOG, FIXTURE_TRACE } from '@/lib/fixtures';
import { withMockApi } from '../../.storybook/withMockApi';
import { ClassifierTraceSheet } from './ClassifierTraceSheet';

const TRACE_PATH = /^\/api\/audit-log\/\d+\/trace$/;

const meta = {
  title: 'Components/ClassifierTraceSheet',
  component: ClassifierTraceSheet,
  args: { entry: { ...FIXTURE_AUDIT_LOG[0], hasTrace: true } },
} satisfies Meta<typeof ClassifierTraceSheet>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Recorded: Story = { decorators: [withMockApi([{ match: TRACE_PATH, body: { exchanges: FIXTURE_TRACE } }])] };

export const LoadFails: Story = { decorators: [withMockApi([{ match: TRACE_PATH, status: 500, body: { error: 'internal error' } }])] };
