import { useState } from 'react';
import { userEvent, within } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { FIXTURE_CONTACTS } from '@/lib/fixtures';
import { ContactFilter } from './ContactFilter';

const meta = {
  title: 'Components/ContactFilter',
  component: ContactFilter,
  args: { contacts: FIXTURE_CONTACTS, value: '', onValueChange: () => {} },
  render: function Stateful({ contacts, value: initial }) {
    const [value, setValue] = useState(initial);
    return <ContactFilter contacts={contacts} value={value} onValueChange={setValue} />;
  },
} satisfies Meta<typeof ContactFilter>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Everyone: Story = {};

export const OneContact: Story = { args: { value: FIXTURE_CONTACTS[2].id } };

export const Open: Story = {
  args: { value: FIXTURE_CONTACTS[2].id },
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: /Filter by contact/ }));
  },
};

export const NothingFound: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: /Filter by contact/ }));
    await userEvent.type(await within(document.body).findByRole('combobox'), 'zzz');
  },
};
