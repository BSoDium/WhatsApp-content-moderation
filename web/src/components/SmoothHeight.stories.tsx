import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '@/components/ui/button';
import { SmoothHeight } from './SmoothHeight';

function Growing() {
  const [long, setLong] = useState(false);
  return (
    <div className="w-72 rounded-3xl bg-group p-4 text-sm">
      <SmoothHeight>
        <p>{long ? 'A few more lines of text, so that the card has to grow to hold all of them. The button below moves along with its edge.' : 'One line.'}</p>
        <Button className="mt-3 rounded-full" onClick={() => setLong(!long)}>
          {long ? 'Less' : 'More'}
        </Button>
      </SmoothHeight>
    </div>
  );
}

const meta = { title: 'Components/SmoothHeight', component: SmoothHeight, args: { children: null }, render: () => <Growing /> } satisfies Meta<typeof SmoothHeight>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
