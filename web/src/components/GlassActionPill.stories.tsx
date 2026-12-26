import { expect, fn, userEvent, within } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { GlassActionPill } from './GlassActionPill';

const meta = {
  title: 'Components/GlassActionPill',
  component: GlassActionPill,
  args: { children: 'Save', onClick: fn() },
} satisfies Meta<typeof GlassActionPill>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Save' }));
    await expect(args.onClick).toHaveBeenCalledOnce();
  },
};

export const Disabled: Story = { args: { disabled: true } };

export const Answering: Story = { args: { answering: true, children: 'Saving…' } };
