import type { Meta, StoryObj } from '@storybook/react-vite';
import { FIXTURE_CONTACTS } from '@/lib/fixtures';
import { ContactChatLink } from './ContactChatLink';

const meta = {
  title: 'Components/ContactChatLink',
  component: ContactChatLink,
  args: { contact: { ...FIXTURE_CONTACTS[0], id: '33639980001@s.whatsapp.net' } },
} satisfies Meta<typeof ContactChatLink>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Narrow: Story = {
  decorators: [
    (Story) => (
      <div className="flex w-72">
        <Story />
      </div>
    ),
  ],
};

export const NumberUnknown: Story = { args: { contact: { ...FIXTURE_CONTACTS[0], id: '123456789012345@lid' } } };
