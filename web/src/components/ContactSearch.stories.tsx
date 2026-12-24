import { fn } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ContactSearch } from './ContactSearch';

const meta = {
  title: 'Components/ContactSearch',
  component: ContactSearch,
  args: { query: '', onQueryChange: fn(), takesFindShortcut: false },
} satisfies Meta<typeof ContactSearch>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const WithQuery: Story = { args: { query: 'Valentin' } };
