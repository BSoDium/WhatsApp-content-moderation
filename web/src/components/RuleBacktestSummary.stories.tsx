import type { Meta, StoryObj } from '@storybook/react-vite';
import { FIXTURE_RULE_SUGGESTION } from '@/lib/fixtures';
import { RuleBacktestSummary } from './RuleBacktestSummary';

const { backtest } = FIXTURE_RULE_SUGGESTION;

const meta = {
  title: 'Components/RuleBacktestSummary',
  component: RuleBacktestSummary,
  args: { backtest },
} satisfies Meta<typeof RuleBacktestSummary>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Better: Story = {};

export const Worse: Story = {
  args: { backtest: { ...backtest, summary: { ...backtest.summary, correctBefore: 6, correctNow: 4 } } },
};

export const NothingElseChanges: Story = {
  args: { backtest: { ...backtest, stillWrong: [], flips: [] } },
};

export const ClassifierFailedOnSome: Story = {
  args: { backtest: { ...backtest, summary: { ...backtest.summary, correctBefore: 2, correctNow: 4, failed: 2 } } },
};

export const ClassifierFailedOnAll: Story = {
  args: { backtest: { ratedOutcomes: Array.from({ length: 7 }, () => null), otherOutcomes: [null, null], stillWrong: [], flips: [], summary: { labelled: 7, correctBefore: 0, correctNow: 0, failed: 7, checkedUnlabelled: 0 } } },
};
