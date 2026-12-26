import type { Meta, StoryObj } from '@storybook/react-vite';
import { MessagesGhost, PolicyGhost, SettingsGhost } from './PageGhosts';

const meta = {
  title: 'Components/PageGhosts',
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const Settings: Story = { render: () => <SettingsGhost /> };

export const Policy: Story = { render: () => <PolicyGhost /> };

export const Messages: Story = { render: () => <MessagesGhost /> };
