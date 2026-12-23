import type { Meta, StoryObj } from '@storybook/react-vite';
import { TitleBarDragArea } from './TitleBarDragArea';

// Invisible by design, and absent outside an installed app: this only checks that it renders in a plain browser tab.
const meta = {
  title: 'Components/TitleBarDragArea',
  component: TitleBarDragArea,
} satisfies Meta<typeof TitleBarDragArea>;

export default meta;
type Story = StoryObj<typeof meta>;

export const InABrowserTab: Story = {};
