import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { GlideHeight } from './GlideHeight';
import { PillButton } from './PillButton';

const meta = {
  title: 'Components/GlideHeight',
  component: GlideHeight,
  args: { phase: '', children: null },
  render: function Swapping() {
    const [long, setLong] = useState(false);
    return (
      <div className="flex max-w-xs flex-col items-start gap-3 text-sm">
        <GlideHeight phase={String(long)}>{long ? 'A longer text, which takes several lines at this width and pushes the button down as it comes in.' : 'A short text.'}</GlideHeight>
        <PillButton onClick={() => setLong(!long)}>Swap</PillButton>
      </div>
    );
  },
} satisfies Meta<typeof GlideHeight>;

export default meta;

export const Default: StoryObj<typeof meta> = {};
