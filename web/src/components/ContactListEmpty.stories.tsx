import type { Meta, StoryObj } from '@storybook/react-vite';
import { ContactListEmpty } from './ContactListEmpty';

const meta = {
  title: 'Components/ContactListEmpty',
  component: ContactListEmpty,
  args: { query: '' },
} satisfies Meta<typeof ContactListEmpty>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NoContacts: Story = {};

export const NoResults: Story = { args: { query: 'zebra' } };

export const LongQuery: Story = { args: { query: 'averyveryverylongnamewithoutasinglespace'.repeat(4) } };
