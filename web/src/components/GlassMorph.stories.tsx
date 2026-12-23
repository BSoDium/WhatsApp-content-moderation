import { Dialog } from 'radix-ui';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { GlassMorph } from './GlassMorph';

const meta = {
  title: 'Components/GlassMorph',
  component: GlassMorph,
  args: {
    align: 'start',
    triggerLabel: 'Show details',
    className: 'w-72 p-4',
    pill: <span className="flex h-12 items-center px-5 font-medium">Details</span>,
    children: (
      <>
        <Dialog.Title className="font-semibold">Details</Dialog.Title>
        <p className="text-sm text-muted-foreground">The pill and this panel are one body of glass.</p>
      </>
    ),
  },
  decorators: [
    (Story) => (
      <div className="flex h-60 w-80">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof GlassMorph>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Shut: Story = {};

export const OpensAndShuts: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Show details' }));
    await expect(await canvas.findByRole('dialog', { name: 'Details' })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(canvas.queryByRole('dialog')).not.toBeInTheDocument());
  },
};
