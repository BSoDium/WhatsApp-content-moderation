import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { CrossFade } from './CrossFade';
import { GlideHeight } from './GlideHeight';
import { PillButton } from './PillButton';

const TEXTS = ['One short line.', 'A longer text that wraps over several lines, so that the height has to change along with the words and the button below slides instead of jumping.'];

const meta = {
  title: 'Components/CrossFade',
  component: CrossFade,
  args: { phase: '0', children: null },
  render: function Swapping() {
    const [index, setIndex] = useState(0);
    return (
      <div className="flex w-72 flex-col items-start gap-3 text-sm">
        <GlideHeight phase={String(index)} className="relative w-full">
          <CrossFade phase={String(index)}>{TEXTS[index]}</CrossFade>
        </GlideHeight>
        <PillButton onClick={() => setIndex(1 - index)}>Swap</PillButton>
      </div>
    );
  },
} satisfies Meta<typeof CrossFade>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithHeight: Story = {};
