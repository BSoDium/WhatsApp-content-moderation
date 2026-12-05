import type { AuditAction, AuditLogEntry, CorrectionKind } from './types';

type BadgeVariant = 'default' | 'secondary' | 'destructive' | 'outline';

interface ActionMeta {
  label: string;
  badgeVariant: BadgeVariant;
  description?: string;
  className?: string;
}

// Red is reserved for failures (classifier_error and the *_failed actions); a delete is the system working as intended, not a failure needing an alarm color.
export const ACTION_META: Record<AuditAction, ActionMeta> = {
  'delete+warn': { label: 'Deleted', badgeVariant: 'default' },
  delete: { label: 'Deleted (grouped)', badgeVariant: 'default', description: 'Deleted without a new strike or warning: same burst, or recently warned' },
  delete_failed: { label: 'Delete failed', badgeVariant: 'destructive' },
  warn_failed: { label: 'Warning failed', badgeVariant: 'destructive', description: 'Deleted, but the warning could not be sent, so no strike was recorded' },
  warning_sent: { label: 'Warning sent', badgeVariant: 'secondary' },
  outgoing: { label: 'Sent by you', badgeVariant: 'outline', description: 'Your own message, kept only as classifier context' },
  none: { label: 'Passed', badgeVariant: 'outline' },
  classifier_error: { label: 'Classifier error', badgeVariant: 'destructive' },
  action_failed: { label: 'Action failed', badgeVariant: 'destructive' },
  shadow: { label: 'Shadow mode', badgeVariant: 'secondary' },
  call_received: { label: 'Call received', badgeVariant: 'outline' },
  call_unanswered: { label: 'Call unanswered', badgeVariant: 'outline' },
  call_answered: { label: 'Call answered', badgeVariant: 'outline' },
  call_nuisance_warned: { label: 'Nuisance call warned', badgeVariant: 'secondary' },
  call_reject_failed: { label: 'Call reject failed', badgeVariant: 'destructive' },
  call_warn_failed: { label: 'Call warning failed', badgeVariant: 'destructive' },
  call_shadow: { label: 'Shadow mode (call)', badgeVariant: 'secondary' },
};

// Every value the filter's Select offers — the order they're listed in.
export const ACTION_FILTER_OPTIONS: AuditAction[] = [
  'delete+warn',
  'delete',
  'delete_failed',
  'warn_failed',
  'warning_sent',
  'outgoing',
  'none',
  'classifier_error',
  'action_failed',
  'shadow',
  'call_received',
  'call_unanswered',
  'call_answered',
  'call_nuisance_warned',
  'call_reject_failed',
  'call_warn_failed',
  'call_shadow',
];

const SHADOW_DESCRIPTION = 'Shadow mode: nothing was done';
const SHADOW_FLAGGED_CLASS = 'border-dashed border-foreground/70 font-semibold';

// Shadow rows carry the classifier's verdict (`flagged`) even though nothing acted on it; surfacing it is the point of shadow mode.
const SHADOW_VERDICT_META: Partial<Record<AuditAction, { flagged: ActionMeta; passed: ActionMeta }>> = {
  shadow: {
    flagged: { label: 'Would delete', badgeVariant: 'outline', description: SHADOW_DESCRIPTION, className: SHADOW_FLAGGED_CLASS },
    passed: { label: 'Would pass', badgeVariant: 'outline', description: SHADOW_DESCRIPTION },
  },
  call_shadow: {
    flagged: { label: 'Would warn (call)', badgeVariant: 'outline', description: SHADOW_DESCRIPTION, className: SHADOW_FLAGGED_CLASS },
    passed: { label: 'Would pass (call)', badgeVariant: 'outline', description: SHADOW_DESCRIPTION },
  },
};

export function actionMeta(action: string, flagged?: boolean | null): ActionMeta {
  const verdictMeta = SHADOW_VERDICT_META[action as AuditAction];
  if (verdictMeta && flagged !== undefined && flagged !== null) return flagged ? verdictMeta.flagged : verdictMeta.passed;
  return (ACTION_META as Record<string, ActionMeta>)[action] ?? { label: action, badgeVariant: 'outline' };
}

const DATE_TIME_FORMAT = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' });

export function formatTimestamp(ms: number): string {
  return DATE_TIME_FORMAT.format(new Date(ms));
}

// Categories come from the classifier as snake_case labels (e.g. "unwanted_contact") — display-only
// formatting, never sent back to the API. Sentence case (not CSS `capitalize`, which title-cases
// every word) so this reads the same wherever it's used.
export function formatCategory(category: string): string {
  const spaced = category.replace(/_/g, ' ');
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

// Mirrors markCorrection's eligibility in src/store/corrections.ts, so the UI only offers what the server will accept.
const FLAGGED_ACTIONS: ReadonlySet<AuditAction> = new Set(['delete+warn', 'delete', 'warn_failed', 'shadow']);
const UNFLAGGED_ACTIONS: ReadonlySet<AuditAction> = new Set(['none', 'shadow']);

export function correctableKind(entry: AuditLogEntry): CorrectionKind | null {
  if (entry.correction || entry.direction !== 'them' || !entry.classificationOk) return null;
  if (entry.flagged === true && FLAGGED_ACTIONS.has(entry.action)) return 'false_positive';
  if (entry.flagged === false && UNFLAGGED_ACTIONS.has(entry.action)) return 'false_negative';
  return null;
}

export const CORRECTION_LABEL: Record<CorrectionKind, string> = {
  false_positive: 'False positive',
  false_negative: 'False negative',
};
