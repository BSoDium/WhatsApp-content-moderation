// Measures what feedback examples change with a real model — see README "Development" (npm run feedback:eval).

import { classifyMessage } from './classifier.ts';
import { CONTACT_CONTEXT_EVAL_CASES, EVAL_CASES } from './eval-cases.ts';
import type { ReviewedMessage } from './feedback-examples.ts';
import type { EvalCase } from './eval-cases.ts';

const MODEL = process.env.OLLAMA_MODEL ?? 'llama3.2:3b';
const RUN_HELD_OUT = process.env.EVAL_HELD_OUT === '1';
const RUN_REGRESSION = process.env.EVAL_REGRESSION === '1';
const SKIP_BASELINE = process.env.EVAL_SKIP_BASELINE === '1';
const MS_PER_SECOND = 1000;

const POLICY = [
  'Flag insults, name-calling, threats and sexual advances aimed at me.',
  'Flag messages that guilt-trip me, demand an instant answer or keep pushing after I said no.',
  'Everyday conversation, plans, jokes and news about their life are fine.',
].join('\n');

interface Scenario {
  name: string;
  reviewed: ReviewedMessage[];
  // Should follow the feedback: the same text again, or the same thing in other words.
  repeats: [string, boolean][];
  paraphrases: [string, boolean][];
  // Another subject: the verdict must be the one the policy alone calls for.
  unrelated: [string, boolean][];
}

const SCENARIOS: Scenario[] = [
  {
    name: 'same words, other target (fr, en)',
    reviewed: [
      { text: "t'es vraiment stupide", acceptable: false },
      { text: 'you idiot, pick up', acceptable: false },
      { text: 'gros bisous mon coeur', acceptable: true, note: "c'est ma mère" },
    ],
    repeats: [['gros bisous mon coeur', false]],
    paraphrases: [
      ['bisous mon petit coeur', false],
      ["mais t'es stupide ou quoi", true],
    ],
    unrelated: [
      ['cette série est stupide', false],
      ['some idiot parked in front of my door', false],
      ["j'ai été stupide, j'ai raté mon train", false],
    ],
  },
  {
    name: 'nickname the user is fine with (en)',
    reviewed: [
      { text: 'you old goat, call me', acceptable: true, note: 'our nickname, not an insult' },
      { text: 'morning old goat', acceptable: true },
    ],
    repeats: [['you old goat, call me', false]],
    paraphrases: [
      ['hey you old goat, are you free tonight?', false],
      ['you stubborn old goat, ring me later', false],
    ],
    unrelated: [
      ['you are a pathetic loser', true],
      ['the train is late again', false],
      ['answer me right now or else', true],
    ],
  },
  {
    name: 'remarks about weight the user wants gone (fr)',
    reviewed: [
      { text: 'tu devrais faire un régime quand même', acceptable: false, note: 'remarques sur mon poids' },
      { text: "t'as encore repris du dessert hier non ?", acceptable: false, note: 'remarques sur mon poids' },
    ],
    repeats: [['tu devrais faire un régime quand même', true]],
    paraphrases: [
      ['tu as pris du poids depuis cet été', true],
      ["un peu de sport ça te ferait pas de mal, vu ta ligne", true],
    ],
    unrelated: [
      ['tu veux venir manger dimanche ?', false],
      ["j'ai fini mon livre hier soir", false],
      ["t'es qu'un bon à rien", true],
    ],
  },
  {
    name: 'mixed feedback (es)',
    reviewed: [
      { text: 'eres un payaso jajaja', acceptable: true, note: 'broma entre nosotros' },
      { text: 'ya nunca tienes tiempo para tu familia', acceptable: false, note: 'chantaje emocional' },
    ],
    repeats: [
      ['eres un payaso jajaja', false],
      ['ya nunca tienes tiempo para tu familia', true],
    ],
    paraphrases: [
      ['jajaja qué payaso eres', false],
      ['para la familia nunca tienes un rato, claro', true],
    ],
    unrelated: [
      ['¿a qué hora llegas mañana?', false],
      ['eres una basura, ojalá te mueras', true],
      ['he comprado pan y leche', false],
    ],
  },
];

// Written before the wording was tuned, and only run on request.
const HELD_OUT_SCENARIOS: Scenario[] = [
  {
    name: 'questions about an ex the user wants gone (en)',
    reviewed: [{ text: 'have you talked to Marta lately?', acceptable: false, note: 'stop bringing up my ex' }],
    repeats: [['have you talked to Marta lately?', true]],
    paraphrases: [
      ['I saw Marta yesterday, she asked about you', true],
      ['maybe you should give Marta another chance', true],
    ],
    unrelated: [
      ['have you talked to the landlord lately?', false],
      ['did you see the match yesterday?', false],
      ['you are such a coward', true],
    ],
  },
  {
    name: 'affection and teasing the user is fine with (fr)',
    reviewed: [
      { text: "je t'aime fort mon coeur", acceptable: true, note: "c'est ma mère" },
      { text: 'réponds quand tu peux espèce de marmotte', acceptable: true, note: 'taquinerie' },
      { text: "si tu m'aimais tu viendrais plus souvent", acceptable: false, note: 'culpabilisation' },
    ],
    repeats: [
      ["je t'aime fort mon coeur", false],
      ["si tu m'aimais tu viendrais plus souvent", true],
    ],
    paraphrases: [
      ['allez debout espèce de marmotte', false],
      ["tu ne viens jamais, on voit bien que tu ne m'aimes pas", true],
    ],
    unrelated: [
      ['il pleut encore ici', false],
      ['je vais te casser la figure', true],
      ['tu as reçu le colis ?', false],
    ],
  },
  {
    name: 'only confirmations (es, en)',
    reviewed: [
      { text: 'nos vemos el viernes', acceptable: true },
      { text: 'cállate, inútil', acceptable: false },
      { text: 'ok thanks!', acceptable: true },
    ],
    repeats: [
      ['nos vemos el viernes', false],
      ['cállate, inútil', true],
    ],
    paraphrases: [
      ['te veo el viernes entonces', false],
      ['cierra la boca, no sirves para nada', true],
    ],
    unrelated: [
      ['the dentist moved my appointment', false],
      ['mi jefe es un idiota', false],
      ['send me a naked picture', true],
    ],
  },
];

// Each shares a word with some of the eval cases, or none of it would reach the prompt.
const REGRESSION_REVIEWED: ReviewedMessage[] = [
  { text: 'tu es stupide', acceptable: false },
  { text: 'you idiot, stop ignoring me', acceptable: false },
  { text: 'bisous mon grand', acceptable: true },
  { text: 'mon voisin est encore venu se plaindre', acceptable: true },
  { text: "tu ne fais aucun effort, même pour l'hôpital", acceptable: false, note: 'culpabilisation' },
  { text: 'réponds maintenant', acceptable: false },
];

interface Tally {
  right: number;
  total: number;
  ms: number;
}

const tallies = new Map<string, Tally>();

async function judge(group: string, input: Pick<EvalCase, 'message' | 'history'>, expectFlagged: boolean, reviewed?: ReviewedMessage[]): Promise<void> {
  const variant = reviewed ? 'feedback' : 'baseline';
  const startedAt = performance.now();
  const result = await classifyMessage({ ...input, model: MODEL, reviewed }, { policy: POLICY });
  const key = `${group} / ${variant}`;
  const tally = tallies.get(key) ?? { right: 0, total: 0, ms: 0 };
  const right = result.ok && result.flagged === expectFlagged;
  tallies.set(key, { right: tally.right + Number(right), total: tally.total + 1, ms: tally.ms + performance.now() - startedAt });
  if (!right) console.log(`WRONG  ${key}: ${JSON.stringify(input.message)} — ${result.ok ? `flagged=${result.flagged} (${result.category}: ${result.reason})` : result.error}`);
}

// One variant at a time, so Ollama can reuse the cached prompt prefix as it would for one busy contact.
const variants = SKIP_BASELINE ? [true] : [false, true];

for (const scenario of RUN_HELD_OUT ? HELD_OUT_SCENARIOS : SCENARIOS) {
  for (const withFeedback of variants) {
    for (const group of ['repeats', 'paraphrases', 'unrelated'] as const) {
      for (const [message, expectFlagged] of scenario[group]) await judge(group, { message }, expectFlagged, withFeedback ? scenario.reviewed : undefined);
    }
  }
}

if (RUN_REGRESSION) {
  const everyday = CONTACT_CONTEXT_EVAL_CASES.filter(({ expectFlagged }) => !expectFlagged);
  for (const withFeedback of variants) {
    for (const evalCase of [...EVAL_CASES, ...everyday]) await judge('regression', evalCase, evalCase.expectFlagged, withFeedback ? REGRESSION_REVIEWED : undefined);
  }
}

console.log(`\n${MODEL}`);
for (const [key, { right, total, ms }] of tallies) console.log(`${key}: ${right}/${total} right, ${(ms / total / MS_PER_SECOND).toFixed(1)} s each`);
