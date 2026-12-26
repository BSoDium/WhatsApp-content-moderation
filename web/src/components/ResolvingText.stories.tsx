import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { PillButton } from './PillButton';
import { ResolvingText } from './ResolvingText';

const meta = {
  title: 'Components/ResolvingText',
  component: ResolvingText,
  args: { text: 'Flag a message when the contact demands that I call back or answer right now ("call me", "réponds-moi").' },
  render: function Replayable(args) {
    const [run, setRun] = useState(0);
    return (
      <div className="flex max-w-sm flex-col items-start gap-3">
        <p className="font-mono text-sm leading-relaxed">
          <ResolvingText key={run} {...args} />
        </p>
        <PillButton onClick={() => setRun(run + 1)}>Replay</PillButton>
      </div>
    );
  },
} satisfies Meta<typeof ResolvingText>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Settling: Story = {};
