import type { Meta, StoryObj } from '@storybook/react-vite';
import { OutcomeMark, type Outcome } from './OutcomeMark';

const OUTCOMES: Outcome[] = ['pending', 'judging', 'right', 'wrong', 'same', 'changed', 'failed'];

const meta = {
  title: 'Components/OutcomeMark',
  component: OutcomeMark,
  args: { outcome: 'right' },
  render: () => (
    <ul className="flex flex-col gap-2 text-sm">
      {OUTCOMES.map((outcome) => (
        <li key={outcome} className="flex items-center gap-3">
          <OutcomeMark outcome={outcome} />
          {outcome}
        </li>
      ))}
    </ul>
  ),
} satisfies Meta<typeof OutcomeMark>;

export default meta;

export const All: StoryObj<typeof meta> = {};
