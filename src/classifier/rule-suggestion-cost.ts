import { loadLabelledExamples } from './labelled-examples.ts';
import { getPolicyText } from './policy.ts';
import { unlabelledSample } from './rule-backtest.ts';
import { GLOBAL_SCOPE } from './rule-suggestion.ts';
import { getMonitored } from '../store/monitored-contacts.ts';

export interface SuggestionCost {
  requests: number;
  tokens: number;
}

// Measured on real runs: the classifier's instructions, a short conversation and the answer, without the rules.
const TOKENS_PER_REQUEST = 1800;
const TOKENS_PER_RULE_CHECK = 450;
const CHARACTERS_PER_TOKEN = 4;

/**
 * Roughly what a suggestion will use, or null without feedback to learn from.
 * One request writes the rule and one judges each message. A good rule
 * overturns the verdicts marked as mistakes, and each of those takes one more
 * to ask today's rule. A contact's rule also has each of its flags checked by
 * a short question. Retries and a rule that changes more come on top.
 */
export function estimateSuggestionCost(scope: string): SuggestionCost | null {
  const isGlobal = scope === GLOBAL_SCOPE;
  const examples = loadLabelledExamples(isGlobal ? undefined : scope);
  if (examples.length === 0) return null;

  const mistakes = examples.filter(({ acceptable, savedFlagged }) => savedFlagged === acceptable).length;
  const requests = 1 + examples.length + unlabelledSample(examples).length + mistakes;
  const contactRule = isGlobal ? '' : (getMonitored(scope)?.context ?? '');
  const ruleTokens = Math.ceil((getPolicyText().length + contactRule.length) / CHARACTERS_PER_TOKEN);
  const ruleChecks = isGlobal ? 0 : examples.filter(({ acceptable }) => !acceptable).length;
  return { requests: requests + ruleChecks, tokens: requests * (TOKENS_PER_REQUEST + ruleTokens) + ruleChecks * TOKENS_PER_RULE_CHECK };
}
