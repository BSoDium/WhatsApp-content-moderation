import { useState } from 'react';
import { expect, fn, userEvent, within } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Textarea } from '@/components/ui/textarea';
import { withMockApi } from '../../.storybook/withMockApi';
import { FIXTURE_RULE_SUGGESTION, FIXTURE_RULE_WRITING, fixtureRuleTesting } from '@/lib/fixtures';
import type { RuleSuggestion, RuleSuggestionStatus } from '@/lib/types';
import { SuggestRule } from './SuggestRule';

const PATH = '/api/rules/suggestion';
const READY: RuleSuggestion = { scope: 'global', ...FIXTURE_RULE_SUGGESTION };
const { backtest } = FIXTURE_RULE_SUGGESTION;
const LONG_RULE = Array.from({ length: 40 }, (_, i) => `Flag a message when the contact asks me for favour number ${i + 1}, or for the money I am said to owe since the last one.`).join('\n');

function withStatus({ apiHost = null, estimate = null, suggestion }: Partial<RuleSuggestionStatus>) {
  let current = suggestion ?? null;
  const body = () => ({ apiHost, estimate, suggestion: current });
  return withMockApi([
    { match: PATH, bodyFn: body },
    {
      method: 'POST',
      match: PATH,
      bodyFn: () => {
        current = { scope: 'global', ...FIXTURE_RULE_WRITING };
        return body();
      },
    },
    {
      method: 'DELETE',
      match: PATH,
      bodyFn: () => {
        current = null;
        return body();
      },
    },
  ]);
}

const meta = {
  title: 'Components/SuggestRule',
  component: SuggestRule,
  args: { scope: 'global', savedRule: FIXTURE_RULE_SUGGESTION.currentRule, draft: null, onDraft: fn(), contactName: () => 'Océane Lacroix' },
  render: function WithEditor({ draft: initial, onDraft, ...args }) {
    const [draft, setDraft] = useState(initial);
    return (
      <div className="flex max-w-xl flex-col gap-4">
        <Textarea aria-label="Rule" value={draft ?? args.savedRule ?? ''} onChange={(event) => setDraft(event.target.value)} />
        <SuggestRule
          {...args}
          draft={draft}
          onDraft={(rule) => {
            onDraft(rule);
            setDraft(rule);
          }}
        />
      </div>
    );
  },
} satisfies Meta<typeof SuggestRule>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Idle: Story = {
  decorators: [withStatus({})],
};

export const SentToAnApi: Story = {
  decorators: [withStatus({ apiHost: 'llm.example.com', estimate: { requests: 27, tokens: 53_800 } })],
};

export const Writing: Story = {
  decorators: [withStatus({ suggestion: { scope: 'global', ...FIXTURE_RULE_WRITING } })],
};

export const Testing: Story = {
  decorators: [withStatus({ suggestion: { scope: 'global', ...fixtureRuleTesting(5) } })],
};

export const RunningElsewhere: Story = {
  decorators: [withStatus({ suggestion: { scope: 'someone@s.whatsapp.net', ...fixtureRuleTesting(3) } })],
};

export const WaitingElsewhere: Story = {
  decorators: [withStatus({ suggestion: { ...READY, scope: 'someone@s.whatsapp.net' } })],
};

export const Failed: Story = {
  decorators: [withStatus({ suggestion: { scope: 'global', status: 'failed', error: 'connect ECONNREFUSED 127.0.0.1:11434', noFeedback: false } })],
};

export const NothingRated: Story = {
  decorators: [withStatus({ suggestion: { scope: 'global', status: 'failed', error: 'There is no feedback to learn from yet.', noFeedback: true } })],
};

export const CouldNotLoad: Story = {
  decorators: [withMockApi([{ match: PATH, status: 500, body: { error: 'Settings store is locked' } }])],
};

export const DiscardFails: Story = {
  decorators: [
    withMockApi([
      { match: PATH, body: { apiHost: null, estimate: null, suggestion: READY } },
      { method: 'DELETE', match: PATH, status: 500, body: { error: 'Request failed (500)' } },
    ]),
  ],
  play: async ({ canvasElement }) => {
    await userEvent.click(await within(canvasElement).findByRole('button', { name: 'Discard' }));
    await expect(await within(canvasElement).findByRole('alert')).toHaveTextContent('Not discarded.');
  },
};

export const Ready: Story = {
  decorators: [withStatus({ suggestion: READY })],
  play: async ({ args, canvasElement }) => {
    await userEvent.click(await within(canvasElement).findByRole('button', { name: 'Use as draft' }));
    await expect(args.onDraft).toHaveBeenCalledWith(FIXTURE_RULE_SUGGESTION.candidate);
  },
};

export const ReadyOverUnsavedEdits: Story = {
  args: { draft: 'Flag insults and threats.' },
  decorators: [withStatus({ suggestion: READY })],
};

export const EditsRestored: Story = {
  args: { draft: 'Flag insults and threats.' },
  decorators: [withStatus({ suggestion: READY })],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByRole('button', { name: 'Use as draft' }));
    await expect(canvas.getByRole('textbox')).toHaveValue(FIXTURE_RULE_SUGGESTION.candidate);
    await userEvent.click(await canvas.findByRole('button', { name: 'Restore my edits' }));
    await expect(canvas.getByRole('textbox')).toHaveValue('Flag insults and threats.');
  },
};

export const SavedRuleChanged: Story = {
  args: { savedRule: 'Flag insults.\nFlag threats.' },
  decorators: [withStatus({ suggestion: READY })],
};

export const WorseThanSaved: Story = {
  decorators: [withStatus({ suggestion: { ...FIXTURE_RULE_SUGGESTION, scope: 'global', candidate: 'Flag everything the contact asks.', backtest: { ...backtest, summary: { ...backtest.summary, correctBefore: 6, correctNow: 4 } } } })],
};

export const VeryLongRule: Story = {
  decorators: [withStatus({ suggestion: { ...FIXTURE_RULE_SUGGESTION, scope: 'global', candidate: LONG_RULE } })],
};
