import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '@/components/ui/button';
import { GhostSwap } from './GhostSwap';
import { SettingsGhost } from './PageGhosts';

const meta = {
  title: 'Components/GhostSwap',
  component: GhostSwap,
  args: {
    ghosted: true,
    ghost: <SettingsGhost />,
    children: <p className="rounded-2xl bg-group p-4">The contents, once their space has stopped changing width.</p>,
  },
} satisfies Meta<typeof GhostSwap>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Ghosted: Story = {};

export const NothingMoving: Story = {
  args: { ghosted: false },
};

export const WaitsForTheContents: Story = {
  render: function LoadableSwap(args) {
    const [ready, setReady] = useState(false);
    return (
      <div className="flex flex-col items-start gap-4">
        <Button onClick={() => setReady(true)}>Finish loading</Button>
        <div className="w-full">
          <GhostSwap {...args} ghosted={args.ghosted && !ready} ready={ready} />
        </div>
      </div>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const contents = canvas.getByText(/The contents/).parentElement;
    await expect(contents).toHaveAttribute('inert');
    await userEvent.click(canvas.getByRole('button', { name: 'Finish loading' }));
    await waitFor(() => expect(contents).not.toHaveAttribute('inert'));
  },
};
