import { fn } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { Contact } from '@/lib/types';
import { ContactNumbersSection } from './ContactNumbersSection';

const ALICE: Contact = { id: '33639980001@s.whatsapp.net', name: 'Alice Moreau', lastMessageAt: Date.now(), isSelf: false, allowSelf: false };
const ALICE_WORK: Contact = { ...ALICE, id: '33639980002@s.whatsapp.net' };
const BOB: Contact = { ...ALICE, id: '33639980003@s.whatsapp.net', name: 'Bob Nguyen' };

const meta = {
  title: 'Components/ContactNumbersSection',
  component: ContactNumbersSection,
  decorators: [
    (Story) => (
      <div className="max-w-lg">
        <Story />
      </div>
    ),
  ],
  args: { contact: ALICE, contacts: [ALICE, BOB], onMerge: fn(async () => true), onSeparate: fn(async () => true) },
} satisfies Meta<typeof ContactNumbersSection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const OneNumber: Story = {};

export const SameNameElsewhere: Story = { args: { contacts: [ALICE, BOB, ALICE_WORK] } };

export const Merged: Story = { args: { contact: { ...ALICE, numbers: [ALICE.id, ALICE_WORK.id] }, contacts: [ALICE, BOB] } };
