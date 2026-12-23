import { fn } from 'storybook/test';
import { Eye, WifiOff } from 'lucide-react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Notice } from './Notice';
import { PillButton } from './PillButton';

const meta = {
  title: 'Components/Notice',
  component: Notice,
  decorators: [
    (Story) => (
      <div className="@container max-w-2xl">
        <Story />
      </div>
    ),
  ],
  args: { tone: 'caution', icon: Eye, title: 'Something to know', children: 'What it means, and what to do about it.' },
} satisfies Meta<typeof Notice>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Caution: Story = {};

export const Failure: Story = { args: { tone: 'error', icon: WifiOff, title: 'WhatsApp is disconnected', children: 'No messages have been moderated since 14:32.' } };

export const WithLink: Story = { args: { link: { destination: 'open Settings', onOpen: fn() } } };

export const WithAction: Story = { args: { tone: 'error', icon: WifiOff, action: <PillButton onClick={fn()}>Retry</PillButton> } };
