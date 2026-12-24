import { useRef } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { VirtualRow } from '@/lib/virtualRows';
import { VirtualList } from './VirtualList';

function VirtualListDemo({ count }: { count: number }) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const rows: VirtualRow[] = Array.from({ length: count }, (_, i) => ({ key: `Row ${i + 1}`, heightRem: 3 }));

  return (
    <div ref={scrollerRef} className="h-80 max-w-sm overflow-y-auto rounded-2xl">
      <VirtualList
        rows={rows}
        renderRow={({ key }) => (
          <li key={key} data-reorder-key={key} className="flex h-12 items-center bg-group px-4">
            {key}
          </li>
        )}
        scrollerRef={scrollerRef}
        contentKey="demo"
        label="Rows"
        busy={false}
        className="relative"
      />
    </div>
  );
}

const meta = {
  title: 'Components/VirtualList',
  component: VirtualListDemo,
} satisfies Meta<typeof VirtualListDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Short: Story = { args: { count: 5 } };

export const TenThousandRows: Story = { args: { count: 10_000 } };
