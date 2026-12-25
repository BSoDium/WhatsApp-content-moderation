import { fn } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { FIXTURE_CONTACTS } from '@/lib/fixtures';
import { MergeMenu } from './MergeMenu';
import { PillButton } from './PillButton';

const [contact, ...candidates] = FIXTURE_CONTACTS.filter(({ isSelf }) => !isSelf);

const meta = {
  title: 'Components/MergeMenu',
  component: MergeMenu,
  args: { contact, candidates, trigger: <PillButton>Merge with…</PillButton>, onMerge: fn() },
} satisfies Meta<typeof MergeMenu>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const SameName: Story = { args: { candidates: [{ ...contact, id: '33639980002@s.whatsapp.net' }, ...candidates] } };
