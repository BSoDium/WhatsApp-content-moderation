import { useState } from 'react';
import { RotateCcw, Sparkles, X } from 'lucide-react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { PillButton } from './PillButton';
import { PillLabel } from './PillLabel';

const LABELS = [
  { icon: Sparkles, label: 'Suggest' },
  { icon: X, label: 'Cancel' },
  { icon: RotateCcw, label: 'Retry' },
];

const meta = {
  title: 'Components/PillLabel',
  component: PillLabel,
  args: { icon: RotateCcw, label: 'Retry' },
} satisfies Meta<typeof PillLabel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Changing: Story = {
  render: function Changing() {
    const [index, setIndex] = useState(0);
    return (
      <PillButton onClick={() => setIndex((index + 1) % LABELS.length)}>
        <PillLabel {...LABELS[index]} />
      </PillButton>
    );
  },
};

export const Turning: Story = {
  render: function Turning(args) {
    const [turns, setTurns] = useState(0);
    return (
      <PillButton onClick={() => setTurns(turns + 1)}>
        <PillLabel {...args} turns={turns} />
      </PillButton>
    );
  },
};
