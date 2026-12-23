import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { UnsavedChangesDialog } from './UnsavedChangesDialog';

const meta = {
  title: 'Components/UnsavedChangesDialog',
  component: UnsavedChangesDialog,
  args: { open: true, contactName: 'Alex Martin', saving: false, onStay: fn(), onDiscard: fn(), onSave: fn() },
} satisfies Meta<typeof UnsavedChangesDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Saving: Story = { args: { saving: true } };

export const SaveKeepsDialogOpen: Story = {
  play: async ({ args }) => {
    const dialog = await within(document.body).findByRole('alertdialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await expect(args.onSave).toHaveBeenCalledOnce();
    await expect(args.onStay).not.toHaveBeenCalled();
    await waitFor(() => expect(dialog).toBeVisible());
  },
};
