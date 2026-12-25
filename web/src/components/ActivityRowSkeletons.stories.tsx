import type { Meta, StoryObj } from '@storybook/react-vite';
import { Table, TableBody } from '@/components/ui/table';
import { ActivityRowSkeletons } from './ActivityRowSkeletons';

const meta = {
  title: 'Components/ActivityRowSkeletons',
  component: ActivityRowSkeletons,
  decorators: [
    (Story) => (
      <div className="@container overflow-hidden rounded-2xl bg-group">
        <Table className="table-fixed">
          <TableBody>
            <Story />
          </TableBody>
        </Table>
      </div>
    ),
  ],
} satisfies Meta<typeof ActivityRowSkeletons>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
