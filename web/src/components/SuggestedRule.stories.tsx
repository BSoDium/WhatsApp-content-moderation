import { fn } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { FIXTURE_RULE_SUGGESTION, FIXTURE_RULE_WRITING, fixtureRuleTesting } from '@/lib/fixtures';
import { SuggestedRule } from './SuggestedRule';

const meta = {
  title: 'Components/SuggestedRule',
  component: SuggestedRule,
  args: { suggestion: { scope: 'global', ...FIXTURE_RULE_WRITING }, savedRule: FIXTURE_RULE_SUGGESTION.currentRule, draft: null, failureNote: null, onUse: fn(), onDiscard: fn(), onSettled: fn() },
} satisfies Meta<typeof SuggestedRule>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Writing: Story = {};

export const TestingRatedMessages: Story = { args: { suggestion: { scope: 'global', ...fixtureRuleTesting(4) } } };

export const TestingOtherMessages: Story = { args: { suggestion: { scope: 'global', ...fixtureRuleTesting(12) } } };

export const Ready: Story = { args: { suggestion: { scope: 'global', ...FIXTURE_RULE_SUGGESTION } } };
