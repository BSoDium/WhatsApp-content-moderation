import { fn } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { PillButton } from './PillButton';
import { BlockMenu } from './BlockMenu';

const DAY_MS = 24 * 60 * 60 * 1000;

const meta = {
  title: 'Components/BlockMenu',
  component: BlockMenu,
  args: { title: 'Block Alice Moreau', align: 'start', trigger: <PillButton>Block…</PillButton>, onBlock: fn() },
} satisfies Meta<typeof BlockMenu>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NewBlock: Story = {};

export const ChangeEnd: Story = { args: { title: 'Change the end', current: { unblockAt: Date.now() + 3 * DAY_MS } } };

export const ChangeFromNoEnd: Story = { args: { title: 'Change the end', current: { unblockAt: null } } };
