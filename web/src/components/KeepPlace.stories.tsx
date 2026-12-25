import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '@/components/ui/button';
import { KeepPlace } from './KeepPlace';

const INITIAL_ROWS = 30;

const meta = {
  title: 'Components/KeepPlace',
  component: KeepPlace,
  args: { coveredTopPx: 0, children: null },
  render: function Growing({ coveredTopPx }) {
    const [newest, setNewest] = useState(INITIAL_ROWS);
    return (
      <div className="flex flex-col gap-3">
        <Button className="self-start" onClick={() => setNewest(newest + 1)}>
          Add a row at the top
        </Button>
        <div className="h-64 overflow-y-auto rounded-2xl bg-group px-4 [overflow-anchor:none]">
          <KeepPlace coveredTopPx={coveredTopPx}>
            {Array.from({ length: newest }, (_, i) => newest - i).map((row) => (
              <p key={row} data-place className="py-2">
                Row {row}
              </p>
            ))}
          </KeepPlace>
        </div>
      </div>
    );
  },
} satisfies Meta<typeof KeepPlace>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
