import type { Meta, StoryObj } from '@storybook/react-vite';
import { fixtureRuleTesting } from '@/lib/fixtures';
import { RuleTestStatus } from './RuleTestStatus';

const meta = {
  title: 'Components/RuleTestStatus',
  component: RuleTestStatus,
  args: { total: 19, test: null },
} satisfies Meta<typeof RuleTestStatus>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Writing: Story = {};

export const FirstMessages: Story = { args: { test: fixtureRuleTesting(1).test } };

export const WithAnEstimate: Story = { args: { test: fixtureRuleTesting(6).test } };
