import { createLogger } from '../cli/logger.ts';
import { classifyMessage } from './classifier.ts';
import { conversationBefore } from './example-context.ts';
import type { LabelledExample } from './labelled-examples.ts';
import type { LlmClient } from './llm-client.ts';
import { getAuditLog } from '../store/audit-log.ts';
import { getCorrectionsByAuditLogId } from '../store/corrections.ts';
import { getMonitored } from '../store/monitored-contacts.ts';

export type RuleKind = 'global' | 'contact';

export interface BacktestInput {
  scope: RuleKind;
  currentRule: string;
  candidate: string;
  examples: LabelledExample[];
  userNames?: string[];
  client?: LlmClient;
  classify?: typeof classifyMessage;
  signal?: AbortSignal;
  onProgress?: (checked: number, total: number) => void;
}

export interface Flip {
  auditLogId: number;
  message: string;
  nowFlagged: boolean;
}

export interface BacktestResult {
  // Reviewed messages the candidate would still get wrong.
  stillWrong: Flip[];
  // Unreviewed messages the candidate judges differently from today's rule.
  flips: Flip[];
  summary: { labelled: number; correctBefore: number; correctNow: number; failed: number; checkedUnlabelled: number };
}

const logger = createLogger('rule-backtest');

type Replayable = Pick<LabelledExample, 'auditLogId' | 'contactId' | 'message' | 'createdAt' | 'savedFlagged'>;

// Bounds how long a backtest can run at CPU decode speeds, where each classification takes seconds.
const MAX_CONTACTS_CHECKED_FOR_FLIPS = 4;
const MAX_UNLABELLED = 12;
const UNLABELLED_LOOKBACK_ROWS = 60;
const CHECKABLE_ACTIONS = ['none', 'shadow', 'delete+warn', 'delete'];

/** Other recent messages of the same contacts, to see what a rule would change beyond the reviewed ones. */
export function unlabelledSample(examples: LabelledExample[]): Replayable[] {
  const contacts = [...new Set(examples.map(({ contactId }) => contactId))].slice(0, MAX_CONTACTS_CHECKED_FOR_FLIPS);
  return contacts.flatMap((contactId) => {
    const recent = getAuditLog(contactId, UNLABELLED_LOOKBACK_ROWS);
    const reviewed = getCorrectionsByAuditLogId(recent.map((row) => row.id));
    return recent
      .filter((row) => row.direction === 'them' && row.classification_ok === 1 && CHECKABLE_ACTIONS.includes(row.action) && !reviewed.has(row.id))
      .slice(0, Math.floor(MAX_UNLABELLED / contacts.length))
      .map((row) => ({ auditLogId: row.id, contactId, message: row.message, createdAt: row.created_at, savedFlagged: row.flagged === 1 }));
  });
}

/**
 * Judges every reviewed message with the candidate, plus a sample of the same
 * contacts' other recent messages, so the operator sees what accepting it
 * would change before it changes anything. Today's rule is only asked where
 * the candidate disagrees with the saved verdict or gets a reviewed message
 * wrong, since every call counts against an API's quota. The price: a change
 * goes unnoticed on an unreviewed message if today's rule would no longer give
 * the saved verdict and the candidate would.
 *
 * Both sides leave out the feedback the live classifier also gets, or a
 * reviewed message would be judged by its own answer.
 *
 * A message the classifier fails on is counted, never guessed: it is left out
 * of both scores and is never a flip.
 */
export async function backtestRule({ scope, currentRule, candidate, examples, userNames, client, classify = classifyMessage, signal, onProgress }: BacktestInput): Promise<BacktestResult> {
  async function flaggedUnder(rule: string, row: Replayable): Promise<boolean | null> {
    const contact = getMonitored(row.contactId);
    const contactContext = scope === 'contact' ? rule : (contact?.context ?? undefined);
    const result = await classify({ message: row.message, sentAt: row.createdAt, history: conversationBefore(row), contactContext, contactAbout: contact?.about ?? undefined, userNames }, { client, policy: scope === 'global' ? rule : undefined });
    if (result.ok) return result.flagged;
    if (!signal?.aborted) logger.warn({ auditLogId: row.auditLogId, error: result.error }, 'backtest classification failed');
    return null;
  }

  async function compare(row: Replayable, shouldFlag?: boolean): Promise<{ before: boolean; now: boolean } | null> {
    const now = await flaggedUnder(candidate, row);
    if (now === null) return null;
    const isWrong = shouldFlag !== undefined && now !== shouldFlag;
    const before = now === row.savedFlagged && !isWrong ? now : await flaggedUnder(currentRule, row);
    return before === null ? null : { before, now };
  }

  const unlabelled = unlabelledSample(examples);
  const total = examples.length + unlabelled.length;
  const summary = { labelled: examples.length, correctBefore: 0, correctNow: 0, failed: 0, checkedUnlabelled: 0 };
  const stillWrong: Flip[] = [];
  const flips: Flip[] = [];
  onProgress?.(0, total);

  for (const [index, example] of examples.entries()) {
    if (signal?.aborted) break;
    const verdicts = await compare(example, !example.acceptable);
    if (verdicts === null) {
      summary.failed += 1;
    } else {
      const { before, now } = verdicts;
      if (before !== example.acceptable) summary.correctBefore += 1;
      if (now !== example.acceptable) summary.correctNow += 1;
      else stillWrong.push({ auditLogId: example.auditLogId, message: example.message, nowFlagged: now });
    }
    onProgress?.(index + 1, total);
  }

  for (const [index, row] of unlabelled.entries()) {
    if (signal?.aborted) break;
    const verdicts = await compare(row);
    if (verdicts !== null) {
      const { before, now } = verdicts;
      summary.checkedUnlabelled += 1;
      if (now !== before) flips.push({ auditLogId: row.auditLogId, message: row.message, nowFlagged: now });
    }
    onProgress?.(examples.length + index + 1, total);
  }

  return { stillWrong, flips, summary };
}
