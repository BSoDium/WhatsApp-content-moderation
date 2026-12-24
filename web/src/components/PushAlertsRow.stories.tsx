import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { PushAlertsRow } from './PushAlertsRow';

const REQUEST_MS = 300;
const request = () => new Promise<void>((resolve) => setTimeout(resolve, REQUEST_MS));

const meta = {
  title: 'Components/PushAlertsRow',
  component: PushAlertsRow,
  args: { status: 'off', saveFailed: false, setEnabled: request },
  decorators: [
    (Story) => (
      <div className="max-w-xl rounded-2xl bg-group px-4">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PushAlertsRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Interactive: Story = {
  render: function Render(args) {
    const [status, setStatus] = useState(args.status);
    return <PushAlertsRow {...args} status={status} setEnabled={(enabled) => request().then(() => setStatus(enabled ? 'on' : 'off'))} />;
  },
};

export const On: Story = { args: { status: 'on' } };

export const Off: Story = {};

export const SaveFailed: Story = { args: { saveFailed: true } };

export const Blocked: Story = { args: { status: 'denied' } };

export const PlainHttp: Story = { args: { status: 'insecure' } };

export const IPhoneBrowser: Story = { args: { status: 'needs-home-screen' } };

export const UnsupportedBrowser: Story = { args: { status: 'unsupported' } };
