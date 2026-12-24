import { useRef } from 'react';
import { fn } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { SwitchLens, type SwitchLensInput } from './SwitchLens';

interface DemoProps extends SwitchLensInput {
  onDrawn: () => void;
  onSettled: () => void;
}

function Demo({ onDrawn, onSettled, ...state }: DemoProps) {
  const input = useRef<SwitchLensInput>(state);
  return (
    <div className="bg-group p-10">
      <span className="relative inline-flex h-[22px] w-[50px]">
        <SwitchLens input={input} startOn={state.on} onDrawn={onDrawn} onSettled={onSettled} />
      </span>
    </div>
  );
}

const meta = {
  title: 'Components/SwitchLens',
  component: Demo,
  args: { on: true, pressed: true, dragPosition: null, onDrawn: fn(), onSettled: fn() },
} satisfies Meta<typeof Demo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const PressedOn: Story = {};

export const PressedOff: Story = { args: { on: false } };

export const DraggedHalfway: Story = { args: { dragPosition: 0.5 } };
