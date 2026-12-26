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
  // Messages outside the feedback, to see what else the candidate would change.
  others?: Replayable[];
  signal?: AbortSignal;
  onProgress?: (progress: BacktestProgress) => void;
}

export interface Flip {
  auditLogId: number;
  message: string;
  nowFlagged: boolean;
}

// Whether each rule judges a reviewed message as the operator did.
export interface RatedOutcome {
  before: boolean;
  now: boolean;
}

export interface BacktestResult {
  // In the order tested, and null where the classifier failed.
  ratedOutcomes: (RatedOutcome | null)[];
  // Whether the candidate judges each unreviewed message differently, in the order tested, and null where the classifier failed.
  otherOutcomes: (boolean | null)[];
  // Reviewed messages the candidate would still get wrong.
  stillWrong: Flip[];
  // Unreviewed messages the candidate judges differently from today's rule.
  flips: Flip[];
  summary: { labelled: number; correctBefore: number; correctNow: number; failed: number; checkedUnlabelled: number };
}

export interface BacktestProgress {
  // The result so far.
  backtest: BacktestResult;
  // The message being judged, or null once all are.
  judging: string | null;
  // The measured pace, or null until enough messages were judged for it to mean something.
  msPerMessage: number | null;
}

const logger = createLogger('rule-backtest');

export type Replayable = Pick<LabelledExample, 'auditLogId' | 'contactId' | 'message' | 'createdAt' | 'savedFlagged'>;

// Bounds how long a backtest can run at CPU decode speeds, where each classification takes seconds.
const MAX_CONTACTS_CHECKED_FOR_FLIPS = 4;
const MAX_UNLABELLED = 12;
const UNLABELLED_LOOKBACK_ROWS = 60;
const MIN_MESSAGES_FOR_PACE = 3;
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
export async function backtestRule({ scope, currentRule, candidate, examples, userNames, client, classify = classifyMessage, others = unlabelledSample(examples), signal, onProgress }: BacktestInput): Promise<BacktestResult> {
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

  const queue = [...examples, ...others];
  const result: BacktestResult = {
    ratedOutcomes: [],
    otherOutcomes: [],
    stillWrong: [],
    flips: [],
    summary: { labelled: examples.length, correctBefore: 0, correctNow: 0, failed: 0, checkedUnlabelled: 0 },
  };
  const { summary, stillWrong, flips, ratedOutcomes, otherOutcomes } = result;
  const startedAt = performance.now();

  function report(): void {
    const checked = ratedOutcomes.length + otherOutcomes.length;
    onProgress?.({
      backtest: structuredClone(result),
      judging: queue[checked]?.message ?? null,
      msPerMessage: checked < MIN_MESSAGES_FOR_PACE ? null : (performance.now() - startedAt) / checked,
    });
  }

  report();

  for (const example of examples) {
    if (signal?.aborted) break;
    const verdicts = await compare(example, !example.acceptable);
    if (verdicts === null) {
      summary.failed += 1;
      ratedOutcomes.push(null);
    } else {
      const { before, now } = verdicts;
      const outcome = { before: before !== example.acceptable, now: now !== example.acceptable };
      if (outcome.before) summary.correctBefore += 1;
      if (outcome.now) summary.correctNow += 1;
      else stillWrong.push({ auditLogId: example.auditLogId, message: example.message, nowFlagged: now });
      ratedOutcomes.push(outcome);
    }
    report();
  }

  for (const row of others) {
    if (signal?.aborted) break;
    const verdicts = await compare(row);
    if (verdicts !== null) {
      const { before, now } = verdicts;
      summary.checkedUnlabelled += 1;
      if (now !== before) flips.push({ auditLogId: row.auditLogId, message: row.message, nowFlagged: now });
    }
    otherOutcomes.push(verdicts && verdicts.now !== verdicts.before);
    report();
  }

  return result;
}
