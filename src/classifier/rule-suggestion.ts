import { createSingleModelLlmClient } from './llm-client.ts';
import { conversationBefore } from './example-context.ts';
import { loadLabelledExamples } from './labelled-examples.ts';
import { getPolicyText } from './policy.ts';
import { backtestRule, unlabelledSample } from './rule-backtest.ts';
import type { BacktestProgress, BacktestResult } from './rule-backtest.ts';
import { createProposerClient, proposeRule } from './rule-proposer.ts';
import { getMonitored } from '../store/monitored-contacts.ts';
import { MAX_CONTEXT_LENGTH, MAX_POLICY_LENGTH } from '../store/rule-limits.ts';
import { getNumberSetting } from '../store/settings.ts';

export interface WrittenRule {
  currentRule: string;
  candidate: string;
  rationale: string;
}

export interface RuleSuggestion extends WrittenRule {
  backtest: BacktestResult;
}

export interface SuggestionProgress {
  // How many reviewed and other messages the rule is tested on.
  rated: number;
  others: number;
  // Null while the rule is being written.
  rule: WrittenRule | null;
  test: BacktestProgress | null;
}

// `noFeedback` marks the refusal that is no fault: there is nothing to learn from yet.
export type RuleSuggestionResult = { ok: true; suggestion: RuleSuggestion } | { ok: false; error: string; noFeedback?: boolean };

interface RuleSuggestionOptions {
  signal: AbortSignal;
  onProgress?: (progress: SuggestionProgress) => void;
  // What contacts call the user, as live moderation is told.
  userNames?: string[];
  propose?: typeof proposeRule;
  backtest?: typeof backtestRule;
}

// The scope that stands for the global policy; any other scope is a contact id.
export const GLOBAL_SCOPE = 'global';
const PROPOSER_CONTEXT_MESSAGES = 3;

/**
 * Writes a rule from the operator's feedback and backtests it, without saving
 * anything: only the operator's own save, through the existing policy and
 * context setters, changes a rule. Fails open: no feedback, an unreachable
 * model or a malformed answer returns { ok: false } and leaves every rule as
 * it was.
 */
export async function suggestRule(scope: string, { signal, onProgress, userNames, propose = proposeRule, backtest = backtestRule }: RuleSuggestionOptions): Promise<RuleSuggestionResult> {
  const isGlobal = scope === GLOBAL_SCOPE;
  const contact = isGlobal ? undefined : getMonitored(scope);
  if (!isGlobal && !contact) return { ok: false, error: 'This contact is not moderated.' };

  const examples = loadLabelledExamples(contact?.contactId);
  if (examples.length === 0) return { ok: false, error: 'There is no feedback to learn from yet. Rate some verdicts in the activity list first.', noFeedback: true };

  const others = unlabelledSample(examples);
  const size = { rated: examples.length, others: others.length };
  onProgress?.({ ...size, rule: null, test: null });

  const kind = isGlobal ? 'global' : 'contact';
  const currentRule = isGlobal ? getPolicyText() : (contact?.context ?? '');
  const proposal = await propose(
    {
      scope: kind,
      currentRule,
      about: contact?.about ?? undefined,
      maxLength: isGlobal ? MAX_POLICY_LENGTH : MAX_CONTEXT_LENGTH,
      examples: examples.map((example) => ({
        message: example.message,
        conversation: conversationBefore(example, PROPOSER_CONTEXT_MESSAGES),
        acceptable: example.acceptable,
        note: example.note,
        contactRules: isGlobal ? (getMonitored(example.contactId)?.context ?? undefined) : undefined,
      })),
    },
    createProposerClient(signal),
  );
  if (!proposal.ok) return { ok: false, error: proposal.error };

  const rule: WrittenRule = { currentRule, candidate: proposal.rule, rationale: proposal.rationale };
  const client = createSingleModelLlmClient(getNumberSetting('CLASSIFIER_TIMEOUT_MS'), signal);
  const result = await backtest({
    scope: kind,
    currentRule,
    candidate: rule.candidate,
    examples,
    others,
    userNames,
    client,
    signal,
    onProgress: (test) => onProgress?.({ ...size, rule, test }),
  });
  return { ok: true, suggestion: { ...rule, backtest: result } };
}
