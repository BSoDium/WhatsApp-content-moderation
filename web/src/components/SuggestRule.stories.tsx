import { expect, fn, userEvent, within } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { withMockApi } from '../../.storybook/withMockApi';
import { FIXTURE_RULE_SUGGESTION } from '@/lib/fixtures';
import type { RuleSuggestionStatus } from '@/lib/types';
import { SuggestRule } from './SuggestRule';

const PATH = '/api/rules/suggestion';

function withStatus(status: RuleSuggestionStatus) {
  return withMockApi([
    { match: PATH, body: status },
    { method: 'POST', match: PATH, body: { ...status, suggestion: { scope: 'global', status: 'running', checked: 0, total: 0 } } },
    { method: 'DELETE', match: PATH, body: { ...status, suggestion: null } },
  ]);
}

const meta = {
  title: 'Components/SuggestRule',
  component: SuggestRule,
  args: { scope: 'global', savedRule: FIXTURE_RULE_SUGGESTION.currentRule, onUse: fn() },
} satisfies Meta<typeof SuggestRule>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Idle: Story = {
  decorators: [withStatus({ apiHost: null, suggestion: null })],
};

export const SentToAnApi: Story = {
  decorators: [withStatus({ apiHost: 'llm.example.com', suggestion: null })],
};

export const Writing: Story = {
  decorators: [withStatus({ apiHost: null, suggestion: { scope: 'global', status: 'running', checked: 0, total: 0 } })],
};

export const Testing: Story = {
  decorators: [withStatus({ apiHost: null, suggestion: { scope: 'global', status: 'running', checked: 11, total: 32 } })],
};

export const RunningElsewhere: Story = {
  decorators: [withStatus({ apiHost: null, suggestion: { scope: 'someone@s.whatsapp.net', status: 'running', checked: 3, total: 20 } })],
};

export const Failed: Story = {
  decorators: [withStatus({ apiHost: null, suggestion: { scope: 'global', status: 'failed', error: 'No rule was written: connect ECONNREFUSED 127.0.0.1:11434' } })],
};

export const Ready: Story = {
  decorators: [withStatus({ apiHost: null, suggestion: { scope: 'global', ...FIXTURE_RULE_SUGGESTION } })],
  play: async ({ args, canvasElement }) => {
    await userEvent.click(await within(canvasElement).findByRole('button', { name: 'Use as draft' }));
    await expect(args.onUse).toHaveBeenCalledWith(FIXTURE_RULE_SUGGESTION.candidate);
  },
};

export const ReadyOverUnsavedEdits: Story = {
  args: { hasUnsavedEdits: true, savedRule: 'Flag insults and threats.' },
  decorators: [withStatus({ apiHost: null, suggestion: { scope: 'global', ...FIXTURE_RULE_SUGGESTION } })],
};
