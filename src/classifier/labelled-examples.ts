import { listReviewedMessages } from '../store/corrections.ts';
import type { CorrectionKind } from '../types.ts';
import { ACCEPTABLE_KINDS, MISTAKE_KINDS } from './feedback-examples.ts';

export interface LabelledExample {
  auditLogId: number;
  contactId: string;
  message: string;
  createdAt: number;
  // The verdict from when the message arrived. null = the classifier failed.
  savedFlagged: boolean | null;
  // What the operator decided, whatever the classifier said.
  acceptable: boolean;
  note: string | null;
}

// Keeps both the prompt and the backtest within what a local model can finish in a few minutes.
const MAX_EXAMPLES = 20;
// Leaves room for messages the classifier got right, which stop a rule from fixing the mistakes by flagging everything.
const MAX_MISTAKES = 14;
const MAX_CANDIDATES = 200;

/** The reviewed messages a rule is written from and tested on, newest feedback first, for one contact or all of them. */
export function loadLabelledExamples(contactId?: string): LabelledExample[] {
  const reviewed = listReviewedMessages(contactId, MAX_CANDIDATES);
  const isMistake = ({ kind }: { kind: CorrectionKind }) => MISTAKE_KINDS.includes(kind);
  const mistakes = reviewed.filter(isMistake);
  const confirmations = reviewed.filter((entry) => !isMistake(entry));
  const picked = [...mistakes.slice(0, Math.max(MAX_MISTAKES, MAX_EXAMPLES - confirmations.length)), ...confirmations].slice(0, MAX_EXAMPLES);
  return picked.map(({ kind, flagged, ...entry }) => ({ ...entry, savedFlagged: flagged === null ? null : flagged === 1, acceptable: ACCEPTABLE_KINDS.includes(kind) }));
}
