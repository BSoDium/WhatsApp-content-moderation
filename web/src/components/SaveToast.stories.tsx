import { useState } from 'react';
import { fn } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '@/components/ui/button';
import type { SaveFailure } from '@/lib/saveFeedback';
import { SaveToast } from './SaveToast';

const FAILURE: SaveFailure = { key: 'a', message: "Couldn't save History limit", reason: 'Settings store is locked', retry: fn(async () => {}) };

const meta = {
  title: 'Components/SaveToast',
  component: SaveToast,
  decorators: [
    (Story) => (
      <div className="flex min-h-24 items-end justify-center rounded-2xl bg-group p-4">
        <Story />
      </div>
    ),
  ],
  args: { state: { phase: 'idle', pending: 0, failures: [] }, onDismiss: fn() },
} satisfies Meta<typeof SaveToast>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Saving: Story = { args: { state: { phase: 'saving', pending: 1, failures: [] } } };

export const Saved: Story = { args: { state: { phase: 'saved', pending: 0, failures: [] } } };

export const Failed: Story = { args: { state: { phase: 'idle', pending: 0, failures: [FAILURE] } } };

export const LongFailure: Story = {
  args: {
    state: {
      phase: 'idle',
      pending: 0,
      failures: [{ ...FAILURE, message: "Couldn't save the unanswered call threshold for Alexandrine Beaumont-Delacroix", reason: 'Request failed (500)' }],
    },
  },
};

export const SeveralFailed: Story = { args: { state: { phase: 'idle', pending: 0, failures: [FAILURE, { ...FAILURE, key: 'b' }] } } };

export const UpdateAvailable: Story = { args: { update: { onUpdate: fn(), onDismiss: fn() } } };

export const Sequence: Story = {
  args: UpdateAvailable.args,
  render: function Sequence(args) {
    const steps = [args.state, { ...args.state, phase: 'saving' as const, pending: 1 }, { ...args.state, phase: 'saved' as const }, { ...args.state, failures: [FAILURE] }];
    const [step, setStep] = useState(0);
    return (
      <div className="flex flex-col items-center gap-4">
        <SaveToast state={steps[step]} onDismiss={() => setStep(0)} update={args.update} />
        <Button variant="outline" onClick={() => setStep((step + 1) % steps.length)}>
          Next state
        </Button>
      </div>
    );
  },
};
