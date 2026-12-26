// `unblockAt` is null for a block that only ends when it is lifted by hand.
export interface BlockState {
  unblockAt: number | null;
}

export interface Contact {
  id: string;
  name: string;
  lastMessageAt: number | null;
  // The account's own contact, and whether TEST_ALLOW_SELF is on; moderating it would be a no-op, so the UI disables the switch.
  isSelf: boolean;
  allowSelf: boolean;
  strikeCount?: number;
  block?: BlockState | null;
  // A same-origin proxy path, never a raw WhatsApp CDN URL; the route can still 404, which the avatar falls back from.
  photoUrl?: string | null;
  // Every number of a merged contact, starting with `id`.
  numbers?: string[];
}

export interface RosterEntry {
  id: string;
  name: string;
  escalationEnabled: boolean;
  context: string | null;
  // Who they are to the user, as background for the model.
  about: string | null;
  paused: boolean;
  strikeCount: number;
  block: BlockState | null;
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
  | 'warning_withdrawn'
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

// The first two say the classifier was wrong, the last two that it was right.
export type FeedbackKind = 'false_positive' | 'false_negative' | 'confirmed_flag' | 'confirmed_pass';

// 'pending' means WhatsApp hasn't done it yet; null that there was nothing to do.
export type UndoStep = 'pending' | 'done' | null;

export interface FeedbackUndo {
  strikeReverted: boolean;
  messageRestored: UndoStep;
  warningWithdrawn: UndoStep;
  contactUnblocked: UndoStep;
  // Other messages under the same warning that still justify its strike.
  keepingStrike: number;
}

// Matches FeedbackView in src/override/feedback-view.ts. `undo` is set once the feedback restored a message, which makes it permanent.
export interface Feedback {
  kind: FeedbackKind;
  note: string | null;
  createdAt: number;
  undo: FeedbackUndo | null;
}

// Matches src/types.ts.
export interface ModelSource {
  backend: 'ollama' | 'api';
  // What the settings asked for, which a router such as FreeLLMAPI may answer with another model.
  model: string;
  answeredBy: string | null;
  host: string | null;
  router: { name: string; provider: string | null } | null;
  // Set when the local model stood in for the API.
  fallbackError: string | null;
}

// Matches ClassifierExchange in src/types.ts. What else a request holds depends on the backend.
export interface ClassifierExchange {
  purpose: 'verdict' | 'contact_rule' | 'feedback';
  backend: 'ollama' | 'api';
  request: { model: string; messages: { role: string; content: string }[]; [setting: string]: unknown };
  reply: string | null;
  reasoning: string | null;
  answeredBy: string | null;
  error: string | null;
  durationMs: number;
}

export interface AuditLogEntry {
  id: number;
  contactId: string;
  // The number it was exchanged with, set only when the contact has several.
  chatId?: string | null;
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
  // Null when no model judged it, or it is older than this record.
  judgedBy?: ModelSource | null;
  feedback?: Feedback | null;
  // Recorded in debug mode, and dropped after a while.
  hasTrace?: boolean;
}

export interface AuditLogPage {
  entries: AuditLogEntry[];
  nextBefore: number | null;
}

export type WhatsAppStatus = 'connecting' | 'open' | 'reconnecting' | 'offline' | 'logged-out' | 'awaiting-link';

export type OutageKind = 'disconnected' | 'logged-out' | 'not-linked' | 'stalled';

export interface WhatsAppOutage {
  kind: OutageKind;
  since: number;
}

// Matches GET /api/status. `outage` is only set once the server considers the drop worth reporting, so a brief reconnect leaves it null.
export interface ServerStatus {
  version: string;
  startedAt: number;
  serverTime: number;
  whatsapp: { status: WhatsAppStatus; since: number; statusCode: number | null; outage: WhatsAppOutage | null };
}

export interface JudgedMessage {
  auditLogId: number;
  message: string;
  nowFlagged: boolean;
}

// Whether each rule judges a rated message as the operator did.
export interface RatedOutcome {
  before: boolean;
  now: boolean;
}

export interface RuleBacktest {
  // In the order tested, and null where the classifier failed.
  ratedOutcomes: (RatedOutcome | null)[];
  // Whether the suggested rule judges each other message differently, and null where the classifier failed.
  otherOutcomes: (boolean | null)[];
  stillWrong: JudgedMessage[];
  flips: JudgedMessage[];
  summary: { labelled: number; correctBefore: number; correctNow: number; failed: number; checkedUnlabelled: number };
}

export interface WrittenRule {
  currentRule: string;
  candidate: string;
  rationale: string;
}

export interface RuleTestProgress {
  // The result so far.
  backtest: RuleBacktest;
  // The message being judged, or null once all are.
  judging: string | null;
  // Null until enough messages were judged for a pace.
  msPerMessage: number | null;
}

// Matches RuleSuggestionState in src/classifier/rule-suggestions.ts. `rule` and `test` are null while the rule is being written.
export type RuleSuggestion = { scope: string } & (
  | { status: 'running'; rated: number; others: number; rule: WrittenRule | null; test: RuleTestProgress | null }
  // `noFeedback` when there is nothing to learn from yet, which is no fault.
  | { status: 'failed'; error: string; noFeedback: boolean }
  | ({ status: 'ready'; backtest: RuleBacktest } & WrittenRule)
);

export interface RuleSuggestionStatus {
  // Where the messages go when an API does the work, or null when it stays on the local Ollama.
  apiHost: string | null;
  // Roughly what a suggestion for the asked scope would use of the API's quota. Null without an API or without feedback.
  estimate: { requests: number; tokens: number } | null;
  suggestion: RuleSuggestion | null;
}
