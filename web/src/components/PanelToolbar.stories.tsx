import { useState } from 'react';
import { expect, fn, userEvent, within } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { PanelToolbar } from './PanelToolbar';

const meta = {
  title: 'Components/PanelToolbar',
  component: PanelToolbar,
  args: { onSelect: fn(), openPanel: null, placement: 'header' },
  render: function SelectableToolbar(args) {
    const [openPanel, setOpenPanel] = useState(args.openPanel);
    return (
      <PanelToolbar
        {...args}
        openPanel={openPanel}
        onSelect={(panel) => {
          setOpenPanel(panel);
          args.onSelect(panel);
        }}
      />
    );
  },
} satisfies Meta<typeof PanelToolbar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Header: Story = {};

export const InTitleBar: Story = {
  args: { placement: 'title-bar' },
};

export const SelectsATab: Story = {
  play: async ({ args, canvasElement }) => {
    const policy = within(canvasElement).getByRole('tab', { name: 'Policy' });
    await userEvent.click(policy);
    await expect(args.onSelect).toHaveBeenCalledWith('policy');
    await expect(policy).toHaveAttribute('aria-selected', 'true');
  },
};

export const Floating: Story = {
  args: { placement: 'floating' },
  decorators: [
    (Story) => (
      <div className="relative isolate w-96 p-4">
        <ul className="space-y-2">
          {Array.from({ length: 6 }, (_, i) => (
            <li key={i} className="rounded-xl bg-emerald-500/20 px-3 py-2">
              Contact {i + 1}
            </li>
          ))}
        </ul>
        <div className="absolute inset-x-0 bottom-8 flex justify-center">
          <Story />
        </div>
      </div>
    ),
  ],
};
