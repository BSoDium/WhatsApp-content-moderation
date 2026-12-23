import { expect, within } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { FIXTURE_STATUS } from '@/lib/fixtures';
import { withMockApi } from '../../.storybook/withMockApi';
import { ServerGate } from './ServerGate';

const meta = {
  title: 'Components/ServerGate',
  component: ServerGate,
  args: { children: <p className="p-6">The control app</p> },
} satisfies Meta<typeof ServerGate>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Reachable: Story = {
  decorators: [withMockApi([{ match: '/api/status', body: FIXTURE_STATUS }])],
};

export const AppNotRunning: Story = {
  decorators: [withMockApi([{ match: '/api/status', status: 502 }])],
  play: async ({ canvasElement }) => {
    await expect(await within(canvasElement).findByText("The app isn't running")).toBeInTheDocument();
  },
};
