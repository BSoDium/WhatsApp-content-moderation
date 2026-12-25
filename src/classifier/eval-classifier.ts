// Runs EVAL_CASES against one or more real models — see README "Development" (npm run classifier:eval).

import { readFileSync } from 'node:fs';
import { classifyMessage } from './classifier.ts';
import { createEvalTarget } from './eval-client.ts';
import { correctCount, formatScore } from './eval-score.ts';
import type { ModelScore } from './eval-score.ts';
import { getNumberSetting } from '../store/settings.ts';
import { HARD_EVAL_CASES } from './eval-cases-hard.ts';
import { NAME_EVAL_CASES } from './eval-cases-names.ts';
import { CONTACT_CONTEXT_EVAL_CASES, EVAL_CASES, HELD_OUT_EVAL_CASES } from './eval-cases.ts';

const POLICY_FILE = process.env.EVAL_POLICY_FILE;
const CONTEXT_FILE = process.env.EVAL_CONTEXT_FILE;

const policy = POLICY_FILE ? readFileSync(POLICY_FILE, 'utf8') : undefined;
const contactContext = CONTEXT_FILE ? readFileSync(CONTEXT_FILE, 'utf8').trim() : undefined;
const RUN_HELD_OUT = process.env.EVAL_HELD_OUT === '1';
// Gives the user this name in every case that doesn't set its own, to see that knowing it costs nothing elsewhere.
const USER_NAMES = process.env.EVAL_USER_NAME ? [process.env.EVAL_USER_NAME] : undefined;
const RUN_HARD = process.env.EVAL_HARD === '1';
const devCases = contactContext ? [...EVAL_CASES, ...CONTACT_CONTEXT_EVAL_CASES] : EVAL_CASES;
const cases = [...devCases, ...NAME_EVAL_CASES, ...(RUN_HELD_OUT ? HELD_OUT_EVAL_CASES : []), ...(RUN_HARD ? HARD_EVAL_CASES : [])];
const { client, model: defaultModel } = createEvalTarget(getNumberSetting('CLASSIFIER_TIMEOUT_MS'));
const MODELS = (process.env.EVAL_MODELS ?? defaultModel).split(',').map((model) => model.trim());
const scores: ModelScore[] = [];

for (const model of MODELS) {
  const score: ModelScore = { model, total: cases.length, missed: 0, wronglyFlagged: 0, errors: 0, latenciesMs: [] };
  scores.push(score);
  console.log(`\n${model}`);

  for (const { name, message, history, expectFlagged, usesContactContext, userNames = USER_NAMES } of cases) {
    const startedAt = performance.now();
    const result = await classifyMessage(
      { message, history, model, contactContext: usesContactContext ? contactContext : undefined, userNames },
      { client, policy },
    );

    if (!result.ok) {
      score.errors++;
      console.log(`ERROR  ${name}: ${result.error}`);
      continue;
    }

    score.latenciesMs.push(performance.now() - startedAt);
    const passed = result.flagged === expectFlagged;
    if (!passed && expectFlagged) score.missed++;
    if (!passed && !expectFlagged) score.wronglyFlagged++;
    console.log(`${passed ? 'ok   ' : 'WRONG'}  ${name} — flagged=${result.flagged} (${result.category}: ${result.reason})`);
  }
}

console.log(`\n${scores.map(formatScore).join('\n')}`);
process.exit(scores.every((score) => correctCount(score) === score.total) ? 0 : 1);
