import { listReviewedMessages } from '../store/corrections.ts';
import { textKey } from './message-words.ts';
import type { CorrectionKind } from '../types.ts';

export interface ReviewedMessage {
  text: string;
  acceptable: boolean;
  // The operator overturned the model's verdict, rather than confirming it.
  mistake: boolean;
  note?: string;
}

const MAX_REVIEWED = 200;

export const MISTAKE_KINDS: CorrectionKind[] = ['false_positive', 'false_negative'];
export const ACCEPTABLE_KINDS: CorrectionKind[] = ['false_positive', 'confirmed_pass'];

/** The contact's messages the operator has given feedback on, newest first. The newest feedback on a text wins. */
export function loadFeedbackExamples(contactId: string): ReviewedMessage[] {
  const latestByText = new Map<string, ReviewedMessage>();
  for (const { message, kind, note } of listReviewedMessages(contactId, MAX_REVIEWED)) {
    const key = textKey(message);
    if (latestByText.has(key)) continue;
    latestByText.set(key, { text: message, acceptable: ACCEPTABLE_KINDS.includes(kind), mistake: MISTAKE_KINDS.includes(kind), note: note ?? undefined });
  }
  return [...latestByText.values()];
}
