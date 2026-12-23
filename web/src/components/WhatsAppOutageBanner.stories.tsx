import type { Meta, StoryObj } from '@storybook/react-vite';
import { WhatsAppOutageBanner } from './WhatsAppOutageBanner';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

const meta = {
  title: 'Components/WhatsAppOutageBanner',
  component: WhatsAppOutageBanner,
  decorators: [
    (Story) => (
      <div className="max-w-lg">
        <Story />
      </div>
    ),
  ],
  args: { outage: { kind: 'disconnected', since: Date.now() - HOUR_MS } },
} satisfies Meta<typeof WhatsAppOutageBanner>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Disconnected: Story = {};

export const LoggedOutDaysAgo: Story = { args: { outage: { kind: 'logged-out', since: Date.now() - 2 * DAY_MS } } };

export const NotLinked: Story = { args: { outage: { kind: 'not-linked', since: Date.now() - HOUR_MS } } };

export const Stalled: Story = { args: { outage: { kind: 'stalled', since: Date.now() - HOUR_MS } } };
