import { listReviewedMessages } from '../store/corrections.ts';
import type { CorrectionKind } from '../types.ts';

export interface ReviewedMessage {
  text: string;
  acceptable: boolean;
  note?: string;
}

// Each example costs prompt tokens on every classification, and the documented target runs on a CPU.
const MAX_EXAMPLES = 6;
const MAX_CANDIDATES = 60;
const MAX_TEXT_LENGTH = 200;
const MAX_NOTE_LENGTH = 120;

const MISTAKE_KINDS: CorrectionKind[] = ['false_positive', 'false_negative'];
const ACCEPTABLE_KINDS: CorrectionKind[] = ['false_positive', 'confirmed_pass'];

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
  return [...mistakes, ...confirmations].slice(0, MAX_EXAMPLES).map(({ message, kind, note }) => ({
    text: clip(message, MAX_TEXT_LENGTH),
    acceptable: ACCEPTABLE_KINDS.includes(kind),
    note: note ? clip(note, MAX_NOTE_LENGTH) : undefined,
  }));
}
