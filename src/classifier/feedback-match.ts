import type { ChatRequest, ChatResponse } from './llm-client.ts';
import type { ReviewedMessage } from './feedback-examples.ts';
import { ALLOWED_QUESTION, SAME_KIND_QUESTION, UNWANTED_QUESTION, comparison } from './feedback-prompts.ts';
import type { FeedbackQuestion } from './feedback-prompts.ts';
import { textKey, topicWords, wordCount } from './message-words.ts';

// Each one costs at least one more model call, and the documented target runs on a CPU.
const MAX_COMPARED = 4;
// "nul" or "whatever" can answer anything, so one word alone never gets a message removed.
const MIN_WORDS_TO_FLAG = 2;

export type AskModel = (request: Omit<ChatRequest, 'model'>) => Promise<ChatResponse>;

async function agrees({ answer, system }: FeedbackQuestion, reviewed: ReviewedMessage, message: string, ask: AskModel): Promise<boolean> {
  const response = await ask({
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: comparison(reviewed, message) },
    ],
    format: { type: 'object', properties: { [answer]: { type: 'boolean' } }, required: [answer] },
    options: { temperature: 0 },
  });
  const reply = JSON.parse(response.message.content) as Record<string, unknown> | null;
  if (typeof reply?.[answer] !== 'boolean') throw new Error(`malformed feedback comparison: ${response.message.content}`);
  return reply[answer];
}

// A wrong removal is worse than a miss, so adding a flag takes two differently worded questions that agree.
async function saysTheSame(reviewed: ReviewedMessage, message: string, ask: AskModel): Promise<boolean> {
  if (reviewed.acceptable) return agrees(ALLOWED_QUESTION, reviewed, message, ask);
  return (await agrees(UNWANTED_QUESTION, reviewed, message, ask)) && (await agrees(SAME_KIND_QUESTION, reviewed, message, ask));
}

function canFlag(text: string): boolean {
  return wordCount(text) >= MIN_WORDS_TO_FLAG;
}

function closestFirst(message: string, reviewed: ReviewedMessage[]): ReviewedMessage[] {
  const words = topicWords(message);
  const sharesWord = ({ text }: ReviewedMessage) => [...topicWords(text)].some((word) => words.has(word));
  return [...reviewed.filter(sharesWord), ...reviewed.filter((entry) => !sharesWord(entry))];
}

export interface FirstVerdict {
  flagged: boolean;
  isBanter: boolean;
}

/**
 * The feedback that overturns the model's own verdict on this message, or
 * undefined when it stands. The same text again follows the feedback without
 * asking the model. Other wordings are compared one by one, and only with
 * verdicts the operator corrected: a confirmed one says the model already gets
 * that kind of message right. Throws when the model fails.
 */
export async function findOverrulingFeedback(message: string, { flagged, isBanter }: FirstVerdict, reviewed: ReviewedMessage[], ask: AskModel): Promise<ReviewedMessage | undefined> {
  if (!flagged && !canFlag(message)) return undefined;

  const repeated = reviewed.find(({ text }) => textKey(text) === textKey(message));
  if (repeated) {
    const agreesAlready = repeated.acceptable !== flagged;
    // A confirmed insult thrown back at the user's own teasing is a different message.
    const otherContext = !repeated.acceptable && !repeated.mistake && isBanter;
    return agreesAlready || otherContext ? undefined : repeated;
  }

  // The comparison doesn't see the conversation, so it can't tell an insult from an answer to the user's teasing.
  if (isBanter) return undefined;

  const opposing = reviewed.filter(({ text, acceptable, mistake }) => mistake && acceptable === flagged && (acceptable || canFlag(text)));
  for (const candidate of closestFirst(message, opposing).slice(0, MAX_COMPARED)) {
    if (await saysTheSame(candidate, message, ask)) return candidate;
  }
  return undefined;
}
