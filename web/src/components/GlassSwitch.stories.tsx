import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { GlassSwitch } from './GlassSwitch';

const REQUEST_MS = 300;
const request = () => new Promise((resolve) => setTimeout(resolve, REQUEST_MS));

const meta = {
  title: 'Components/GlassSwitch',
  component: GlassSwitch,
  args: { label: 'Escalation', checked: false, onCheckedChange: request },
} satisfies Meta<typeof GlassSwitch>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Interactive: Story = {
  render: function Render(args) {
    const [checked, setChecked] = useState(true);
    return <GlassSwitch {...args} checked={checked} onCheckedChange={(next) => request().then(() => setChecked(next))} />;
  },
};

export const Disabled: Story = { args: { checked: true, disabled: true } };

export const RevertsWhenSaveFails: Story = {
  play: async ({ canvasElement }) => {
    const control = within(canvasElement).getByRole('switch', { name: 'Escalation' });
    await userEvent.click(control);
    await expect(control).toBeChecked();
    await waitFor(() => expect(control).not.toBeChecked());
  },
};

export const KeyboardAfterPointer: Story = {
  render: function Render(args) {
    const [checked, setChecked] = useState(false);
    const [pending, setPending] = useState(false);
    async function save(next: boolean) {
      setPending(true);
      await request();
      setChecked(next);
      setPending(false);
    }
    return <GlassSwitch {...args} checked={checked} disabled={pending} onCheckedChange={save} />;
  },
  play: async ({ canvasElement }) => {
    const control = within(canvasElement).getByRole('switch', { name: 'Escalation' });
    await userEvent.click(control);
    await waitFor(() => expect(control).toBeEnabled());
    control.focus();
    await userEvent.keyboard(' ');
    await waitFor(() => expect(control).not.toBeChecked());
  },
};
