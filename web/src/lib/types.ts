export interface Contact {
  id: string;
  name: string;
  lastMessageAt: number | null;
  // The account's own contact, and whether TEST_ALLOW_SELF is on; moderating it would be a no-op, so the UI disables the switch.
  isSelf: boolean;
  allowSelf: boolean;
  strikeCount?: number;
  block?: { unblockAt: number } | null;
  // A same-origin proxy path, never a raw WhatsApp CDN URL; the route can still 404, which the avatar falls back from.
  photoUrl?: string | null;
}

export interface RosterEntry {
  id: string;
  name: string;
  escalationEnabled: boolean;
  context: string | null;
  paused: boolean;
  strikeCount: number;
  block: { unblockAt: number } | null;
  callNuisance: { unansweredCount: number; strikeCount: number; threshold: number; thresholdOverride: number | null };
  blockBackoff: { maxDurationMs: number; maxDurationOverrideMs: number | null };
}

// Matches src/store/settings.ts's SettingDef/SettingView shape.
export interface Setting {
  key: string;
  section: 'general' | 'classifier' | 'warning' | 'strikes' | 'calls';
  label: string;
  description: string;
  type: 'string' | 'int' | 'float' | 'bool';
  value: string;
  default: string;
  // Mirrors SettingDef in src/store/settings.ts, for client-side validation.
  min?: number;
  required?: boolean;
  options?: readonly string[];
  // The value is a mask saying one is set, never the secret itself.
  secret?: boolean;
}

// Matches GET /api/meta.
export interface SignedInUser {
  login: string;
  name: string;
  pictureUrl: string | null;
  tailnet: string | null;
}

export interface Meta {
  authRequired: boolean;
  user: SignedInUser | null;
}

export interface ControlError {
  title: string;
  description: string;
  retry?: () => void | Promise<void>;
}

export type OverrideCommand = 'pause' | 'resume' | 'unblock' | 'reset-strikes';

export interface Stats {
  monitoredCount: number;
  activeBlocks: number;
  totalLogged: number;
  totalFlaggedDeleted: number;
  totalWarningsSent: number;
  totalClassifierErrors: number;
  byCategory: { category: string; count: number }[];
}

// Matches every action moderation-pipeline.ts/call-pipeline.ts's logMessage() can record.
export type AuditAction =
  | 'none'
  | 'delete+warn'
  | 'delete'
  | 'delete_failed'
  | 'warn_failed'
  | 'warning_sent'
  | 'outgoing'
  | 'classifier_error'
  | 'action_failed'
  | 'shadow'
  | 'call_received'
  | 'call_unanswered'
  | 'call_answered'
  | 'call_nuisance_warned'
  | 'call_reject_failed'
  | 'call_warn_failed'
  | 'call_shadow';

export type CorrectionKind = 'false_positive' | 'false_negative' | 'confirmed_flag' | 'confirmed_pass';

// Matches the `correction` field of GET /api/audit-log entries (src/web/control-server.ts).
export interface Correction {
  id: number;
  kind: CorrectionKind;
  note: string | null;
  strikeReverted: boolean;
  createdAt: number;
}

export interface AuditLogEntry {
  id: number;
  contactId: string;
  contactName: string;
  direction: 'me' | 'them';
  message: string;
  classificationOk: boolean;
  flagged: boolean | null;
  category: string | null;
  reason: string | null;
  error: string | null;
  action: AuditAction;
  createdAt: number;
  correction?: Correction | null;
}

export interface AuditLogPage {
  entries: AuditLogEntry[];
  nextBefore: number | null;
}

export type WhatsAppStatus = 'connecting' | 'open' | 'reconnecting' | 'offline' | 'logged-out' | 'awaiting-link';

// Matches GET /api/status.
export interface ServerStatus {
  version: string;
  startedAt: number;
  serverTime: number;
  whatsapp: { status: WhatsAppStatus; since: number; statusCode: number | null };
}

// Matches POST /api/rules/suggest (src/classifier/rule-suggestion.ts).
export interface RuleSuggestion {
  currentRule: string;
  candidate: string;
  rationale: string;
  backtest: {
    labelled: { auditLogId: number; message: string; verdict: 'acceptable' | 'unacceptable'; nowFlagged: boolean | null; wasCorrect: boolean; nowCorrect: boolean | null }[];
    flips: { auditLogId: number; message: string; wasFlagged: boolean; nowFlagged: boolean }[];
    summary: { labelled: number; correctBefore: number; correctNow: number; failed: number; checkedUnlabelled: number };
  };
}
