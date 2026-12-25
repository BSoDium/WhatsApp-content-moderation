import type { Meta, StoryObj } from '@storybook/react-vite';
import { SaveStatus } from './SaveStatus';

const meta = {
  title: 'Components/SaveStatus',
  component: SaveStatus,
  args: { state: { phase: 'saved', pending: 0, failures: [] }, updateAvailable: true },
} satisfies Meta<typeof SaveStatus>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Only screen readers get to see it. */
export const Default: Story = {};
