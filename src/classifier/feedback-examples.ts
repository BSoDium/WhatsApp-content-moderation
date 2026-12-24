import { listReviewedMessages } from '../store/corrections.ts';
import type { CorrectionKind } from '../types.ts';

export interface ReviewedMessage {
  text: string;
  acceptable: boolean;
  note?: string;
}

// Each example costs prompt tokens, and the documented target runs on a CPU.
const MAX_EXAMPLES = 6;
const MAX_CANDIDATES = 60;
const MAX_TEXT_LENGTH = 200;
const MAX_NOTE_LENGTH = 120;

const MISTAKE_KINDS: CorrectionKind[] = ['false_positive', 'false_negative'];
const ACCEPTABLE_KINDS: CorrectionKind[] = ['false_positive', 'confirmed_pass'];

// Common words that say nothing about what a message is about, in the languages the examples above cover.
const FILLER_WORDS = new Set(
  (
    'about been come could does dont from good have here just know like more much never only really some still that them then there they this today very want well were what when where will with would your youre ' +
    'alors aussi avec avoir bien cette comme dans demain elle encore etre faire fais fait jamais juste mais meme moins nous parce pour pourquoi quand quel quelle quoi rien sans suis sont toujours tout tres vais veux viens vraiment votre vous ' +
    'ahora algo aqui bien como cuando donde eres esta estas este esto hacer hasta mucho nada nunca para pero porque puede puedes quiero siempre solo tambien tengo tiene tienes todo vamos ' +
    'aber auch dann dein deine doch eine einen haben habe heute ich immer kann mein meine mich mehr nicht nein noch oder schon sehr sind wenn wieder wird'
  ).split(' '),
);
const MIN_TOPIC_WORD_LENGTH = 4;

function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

function topicWords(text: string): Set<string> {
  const words = normalize(text).match(/[\p{L}\p{N}]+/gu) ?? [];
  return new Set(words.filter((word) => word.length >= MIN_TOPIC_WORD_LENGTH && !FILLER_WORDS.has(word)));
}

/**
 * The feedback worth showing the classifier for this message: on the same
 * text, or sharing a topic word with it. Measured with llama3.2:3b (npm run
 * feedback:eval), feedback on another subject makes it flag harmless messages
 * it otherwise lets through.
 */
export function reviewedLike(message: string, reviewed: ReviewedMessage[]): ReviewedMessage[] {
  const words = topicWords(message);
  return reviewed.filter(({ text }) => normalize(text) === normalize(message) || [...topicWords(text)].some((word) => words.has(word))).slice(0, MAX_EXAMPLES);
}

function clip(text: string, maxLength: number): string {
  return text.length > maxLength ? `${text.slice(0, maxLength)}…` : text;
}

/**
 * The contact's messages the operator has given feedback on, as examples for
 * the classifier. Mistakes come before confirmations, because they are what
 * the model gets wrong without help; the newest feedback on a text wins.
 */
export function loadFeedbackExamples(contactId: string): ReviewedMessage[] {
  const latestByText = new Map<string, ReturnType<typeof listReviewedMessages>[number]>();
  for (const reviewed of listReviewedMessages(contactId, MAX_CANDIDATES)) {
    const key = reviewed.message.trim().toLowerCase();
    if (!latestByText.has(key)) latestByText.set(key, reviewed);
  }
  const reviewed = [...latestByText.values()];
  const mistakes = reviewed.filter(({ kind }) => MISTAKE_KINDS.includes(kind));
  const confirmations = reviewed.filter(({ kind }) => !MISTAKE_KINDS.includes(kind));
  return [...mistakes, ...confirmations].map(({ message, kind, note }) => ({
    text: clip(message, MAX_TEXT_LENGTH),
    acceptable: ACCEPTABLE_KINDS.includes(kind),
    note: note ? clip(note, MAX_NOTE_LENGTH) : undefined,
  }));
}
