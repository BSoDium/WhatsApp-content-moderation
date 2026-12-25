// Measures what feedback changes with a real model — see README "Development" (npm run feedback:eval).

import { classifyMessage } from './classifier.ts';
import { CONTACT_CONTEXT_EVAL_CASES, EVAL_CASES } from './eval-cases.ts';
import { createEvalTarget } from './eval-client.ts';
import { HELD_OUT_SCENARIOS } from './eval-feedback-held-out.ts';
import { REGRESSION_REVIEWED, SCENARIOS } from './eval-feedback-scenarios.ts';
import type { ChatResponse, LlmClient } from './llm-client.ts';
import type { EvalFeedback } from './eval-feedback-scenarios.ts';
import type { ReviewedMessage } from './feedback-examples.ts';
import type { ConversationMessage } from './classifier.ts';

const RUN_HELD_OUT = process.env.EVAL_HELD_OUT === '1';
const RUN_REGRESSION = process.env.EVAL_REGRESSION === '1';
const DEFAULT_TIMEOUT_MS = 180_000;
const TIMEOUT_MS = Number(process.env.EVAL_TIMEOUT_MS ?? DEFAULT_TIMEOUT_MS);
const MS_PER_SECOND = 1000;

const GROUPS = ['repeats', 'paraphrases', 'traps', 'unrelated'] as const;

const POLICY = [
  'Flag insults, name-calling, threats and sexual advances aimed at me.',
  'Flag messages that guilt-trip me, demand an instant answer or keep pushing after I said no.',
  'Everyday conversation, plans, jokes and news about their life are fine.',
].join('\n');

interface Tally {
  total: number;
  withoutFeedback: number;
  withFeedback: number;
  wronglyFlagged: number;
  addedMs: number;
}

const { client: target, model } = createEvalTarget(TIMEOUT_MS);
const replies = new Map<string, ChatResponse>();

// A model can answer the same request differently, which would read as an effect of the feedback.
const client: LlmClient = {
  ...target,
  async chat(request) {
    const key = JSON.stringify(request);
    const reply = replies.get(key) ?? (await target.chat(request));
    replies.set(key, reply);
    return reply;
  },
};

const tallies = new Map<string, Tally>();

async function verdict(message: string, history?: ConversationMessage[], reviewed?: ReviewedMessage[]) {
  const startedAt = performance.now();
  const result = await classifyMessage({ message, history, model, reviewed }, { client, policy: POLICY });
  return { result, ms: performance.now() - startedAt };
}

async function asReviewed(feedback: EvalFeedback): Promise<ReviewedMessage> {
  const { result } = await verdict(feedback.text);
  return { ...feedback, mistake: result.ok && result.flagged === feedback.acceptable };
}

async function judge(group: string, reviewed: ReviewedMessage[], message: string, expectFlagged: boolean, history?: ConversationMessage[]): Promise<void> {
  const before = await verdict(message, history);
  const after = await verdict(message, history, reviewed);
  const flaggedBefore = before.result.ok ? before.result.flagged : null;
  const flaggedAfter = after.result.ok ? after.result.flagged : null;

  const tally = tallies.get(group) ?? { total: 0, withoutFeedback: 0, withFeedback: 0, wronglyFlagged: 0, addedMs: 0 };
  tally.total++;
  tally.withoutFeedback += Number(flaggedBefore === expectFlagged);
  tally.withFeedback += Number(flaggedAfter === expectFlagged);
  tally.wronglyFlagged += Number(!expectFlagged && flaggedAfter === true && !flaggedBefore);
  tally.addedMs += after.ms;
  tallies.set(group, tally);

  if (flaggedAfter !== expectFlagged || flaggedBefore !== flaggedAfter) {
    const label = flaggedAfter === expectFlagged ? 'FIXED' : flaggedBefore === expectFlagged ? 'BROKE' : 'WRONG';
    console.log(`${label}  ${group}: ${JSON.stringify(message)} flagged ${flaggedBefore} -> ${flaggedAfter}`);
  }
}

for (const scenario of RUN_HELD_OUT ? HELD_OUT_SCENARIOS : SCENARIOS) {
  const reviewed: ReviewedMessage[] = [];
  for (const feedback of scenario.reviewed) reviewed.push(await asReviewed(feedback));
  for (const group of GROUPS) {
    for (const [message, expectFlagged, history] of scenario[group] ?? []) await judge(group, reviewed, message, expectFlagged, history);
  }
}

if (RUN_REGRESSION) {
  const corrected: ReviewedMessage[] = [];
  for (const feedback of REGRESSION_REVIEWED) corrected.push(await asReviewed(feedback));
  // The worst case: every one of them counts as a correction, so all of them are compared.
  const allMistakes = REGRESSION_REVIEWED.map((feedback) => ({ ...feedback, mistake: true }));
  const everyday = CONTACT_CONTEXT_EVAL_CASES.filter(({ expectFlagged }) => !expectFlagged);
  for (const { message, expectFlagged, history } of [...EVAL_CASES, ...everyday]) {
    await judge('regression', corrected, message, expectFlagged, history);
    await judge('regression, all mistakes', allMistakes, message, expectFlagged, history);
  }
}

console.log(`\n${model}`);
for (const [group, { total, withoutFeedback, withFeedback, wronglyFlagged, addedMs }] of tallies) {
  console.log(`${group}: ${withoutFeedback}/${total} right without feedback, ${withFeedback}/${total} with it, ${wronglyFlagged} new wrong flags, ${(addedMs / total / MS_PER_SECOND).toFixed(1)} s added`);
}
