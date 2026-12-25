import type { Meta, StoryObj } from '@storybook/react-vite';
import { FIXTURE_RULE_SUGGESTION, fixtureRuleTesting } from '@/lib/fixtures';
import type { RuleBacktest } from '@/lib/types';
import { RuleOutcomes } from './RuleOutcomes';

const { backtest } = FIXTURE_RULE_SUGGESTION;
const MANY = 64;
const MANY_RATED: RuleBacktest['ratedOutcomes'] = Array.from({ length: MANY }, (_, i) => (i % 17 === 5 ? null : { before: i % 3 !== 0, now: i % 11 !== 0 }));

const meta = {
  title: 'Components/RuleOutcomes',
  component: RuleOutcomes,
  args: { rated: 7, others: 12, backtest },
  decorators: [
    (Story) => (
      <div className="max-w-80">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof RuleOutcomes>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Waiting: Story = { args: { backtest: null } };

export const Testing: Story = { args: { backtest: fixtureRuleTesting(4).test?.backtest, judging: true } };

export const Finished: Story = {};

export const OneMessage: Story = {
  args: { rated: 1, others: 0, backtest: { ...backtest, ratedOutcomes: [{ before: false, now: true }], otherOutcomes: [], summary: { labelled: 1, correctBefore: 0, correctNow: 1, failed: 0, checkedUnlabelled: 0 } } },
};

// As many as the server tests a rule on.
export const FullTest: Story = {
  args: { rated: 20, others: 12, backtest: { ...backtest, ratedOutcomes: MANY_RATED.slice(0, 20), summary: { labelled: 20, correctBefore: 12, correctNow: 17, failed: 1, checkedUnlabelled: 12 } } },
};

export const ManyMessages: Story = {
  args: { rated: MANY, others: 12, backtest: { ...backtest, ratedOutcomes: MANY_RATED, summary: { labelled: MANY, correctBefore: 40, correctNow: 55, failed: 4, checkedUnlabelled: 12 } } },
};
