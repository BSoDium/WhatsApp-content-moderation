import type { Meta, StoryObj } from '@storybook/react-vite';
import { ServerUnreachable } from './ServerUnreachable';

const meta = {
  title: 'Components/ServerUnreachable',
  component: ServerUnreachable,
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story) => (
      <div className="h-screen">
        <Story />
      </div>
    ),
  ],
  args: { reason: 'no-route', onTailnet: true, onRetry: async () => {} },
} satisfies Meta<typeof ServerUnreachable>;

export default meta;
type Story = StoryObj<typeof meta>;

export const TailscaleOff: Story = { args: { userAgent: 'Mozilla/5.0 (Linux; Android 10; K)' } };

export const TailscaleOffWithoutAppLink: Story = { args: { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' } };

export const LocalNetwork: Story = { args: { onTailnet: false } };

export const DeviceOffline: Story = { args: { reason: 'device-offline' } };

export const AppNotRunning: Story = { args: { reason: 'server-down' } };
