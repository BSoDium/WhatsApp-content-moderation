import type { WAMessageKey } from '@whiskeysockets/baileys';

export type Classification =
  | { ok: true; flagged: boolean; category: string; reason: string; judgedBy?: ModelSource }
  | { ok: false; error: string };

// Which model gave a reply, and how it was reached.
export interface ModelSource {
  backend: 'ollama' | 'api';
  // The model the settings name. A router such as FreeLLMAPI may answer with another one.
  model: string;
  answeredBy: string | null;
  // The API's host, null for Ollama.
  host: string | null;
  // Set when the API is FreeLLMAPI: `provider` is the service it passed the request to, when it says.
  router: { name: 'FreeLLMAPI'; provider: string | null } | null;
  // Why the API gave no usable answer, when the local model stood in for it.
  fallbackError: string | null;
}

// One request to a language model as it left the app, and what came back.
export interface ModelExchange {
  backend: 'ollama' | 'api';
  request: object;
  // null when no reply arrived; `error` then says why.
  reply: string | null;
  // What a reasoning model thought before replying, when the backend passes it on.
  reasoning: string | null;
  // The model that replied, which a router such as FreeLLMAPI picks itself.
  answeredBy: string | null;
  error: string | null;
  durationMs: number;
}

// 'contact_rule' asks whether the contact's own rules flag the message, 'feedback' compares it with an earlier one the user gave feedback on.
export interface ClassifierExchange extends ModelExchange {
  purpose: 'verdict' | 'contact_rule' | 'feedback';
}

export interface IncomingMessage {
  text: string;
  key: WAMessageKey;
  timestamp: number;
  // Sent while WhatsApp was disconnected and only handed over on reconnect.
  missed?: true;
}

export interface BlockRecord {
  id: number;
  contact_id: string;
  blocked_at: number;
  unblock_at: number | null;
  unblocked_at: number | null;
  cause_audit_log_id: number | null;
}

export interface AuditLogRecord {
  id: number;
  contact_id: string;
  chat_id: string | null;
  direction: 'me' | 'them';
  message: string;
  classification_ok: number;
  flagged: number | null;
  category: string | null;
  reason: string | null;
  error: string | null;
  action: string;
  created_at: number;
  wa_message_id: string | null;
  judged_by: ModelSource | null;
}

export interface ContactRecord {
  contact_id: string;
  name: string | null;
  notify: string | null;
  verified_name: string | null;
  lid: string | null;
  last_message_at: number | null;
}

export interface MonitoredContactRecord {
  contact_id: string;
  escalation_enabled: number;
  added_at: number;
  context: string | null;
  about: string | null;
  call_nuisance_threshold: number | null;
  block_backoff_max_ms: number | null;
}

export interface StrikeRecord {
  count: number;
}

export interface CallStrikeRecord {
  unanswered_count: number;
  strike_count: number;
}

export interface SettingRecord {
  key: string;
  value: string;
  updated_at: number;
}

// The first two say the classifier was wrong, the last two that it was right.
export type CorrectionKind = 'false_positive' | 'false_negative' | 'confirmed_flag' | 'confirmed_pass';

// 'pending' is retried when WhatsApp reconnects, or when the same correction is sent again.
export type UndoStep = 'pending' | 'done';

export interface CorrectionRecord {
  id: number;
  audit_log_id: number;
  contact_id: string;
  kind: CorrectionKind;
  note: string | null;
  strike_reverted: number;
  message_restored: UndoStep | null;
  warning_withdrawn: UndoStep | null;
  contact_unblocked: UndoStep | null;
  created_at: number;
}
