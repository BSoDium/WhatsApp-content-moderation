import { createLogger } from '../cli/logger.ts';
import { eq } from 'drizzle-orm';
import { getOrm } from './db.ts';
import { emitControlEvent } from './events.ts';
import { excluded } from './excluded.ts';
import { settings } from './schema.ts';
import type { SettingRecord } from '../types.ts';

const logger = createLogger('settings');

const DEFAULT_STRIKE_COOLDOWN_MS = 5 * 60 * 1000;
const DEFAULT_STRIKE_DECAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_MISSED_MESSAGE_MAX_AGE_MS = 24 * 60 * 60 * 1000;
// A few MB, at 6 to 8 KB each with a short policy.
export const MAX_CLASSIFIER_TRACES = 500;
const DAYS_PER_WEEK = 7;
const DEFAULT_BACKOFF_WEEK_MS = DAYS_PER_WEEK * DEFAULT_STRIKE_DECAY_MS;

export type SettingSection = 'general' | 'classifier' | 'warning' | 'strikes' | 'calls';
export type SettingType = 'string' | 'int' | 'float' | 'bool';

export interface SettingDef {
  key: string;
  section: SettingSection;
  label: string;
  description: string;
  type: SettingType;
  default: string;
  // Inclusive lower bound for 'int'/'float' types — most of these are
  // durations/counts that are meaningless at zero or negative.
  min?: number;
  // 'string' types only: rejects blank, for the rare setting (a fail-open
  // fallback message) where an empty value would defeat its own purpose.
  required?: boolean;
  // 'string' types only: the complete set of accepted values, rendered as a picker.
  options?: readonly string[];
  // 'string' types only: never sent back to the browser, only a mask saying a value is set.
  secret?: boolean;
}

export const SECRET_MASK = '••••••••';

// Hardcoded here, not read from process.env — moderation tuning lives
// entirely in the web control app, see docs/decisions.md.
export const SETTINGS: readonly SettingDef[] = [
  {
    key: 'SHADOW_MODE',
    section: 'general',
    label: 'Shadow mode',
    description: 'Classify and log every message without deleting, warning, or blocking. Review the activity log before turning this off.',
    type: 'bool',
    default: '1',
  },
  {
    key: 'MISSED_MESSAGE_MAX_AGE_MS',
    section: 'general',
    label: 'Catch-up window (ms)',
    description:
      'Messages that arrive while WhatsApp is disconnected are moderated once it is back, unless they are older than this. 0 leaves all of them alone. Default: 24h.',
    type: 'int',
    default: String(DEFAULT_MISSED_MESSAGE_MAX_AGE_MS),
    min: 0,
  },
  {
    key: 'USER_NAMES',
    section: 'classifier',
    label: 'Your name',
    description:
      'Names and nicknames your contacts use for you, separated by commas, so the model knows a message is aimed at you and not at someone else. Left blank, your WhatsApp profile name is used.',
    type: 'string',
    default: '',
  },
  {
    key: 'LLM_PROVIDER',
    section: 'classifier',
    label: 'LLM provider',
    description:
      'Ollama runs the model on your own machine. An API (FreeLLMAPI, OpenRouter, vLLM, OpenAI...) can offer far stronger models, but receives every classified message and recent conversation, so only choose one you trust with these chats.',
    type: 'string',
    default: 'ollama',
    options: ['ollama', 'openai'],
  },
  {
    key: 'LLM_BASE_URL',
    section: 'classifier',
    label: 'API base URL',
    description:
      'The OpenAI-compatible address that serves /chat/completions, e.g. https://openrouter.ai/api/v1. Moving it to another server clears the saved key.',
    type: 'string',
    default: '',
  },
  {
    key: 'LLM_API_KEY',
    section: 'classifier',
    label: 'API key',
    description:
      'Sent as a bearer token to the API above. Stored in the local database and never shown again once saved. Leave blank for a server that needs none.',
    type: 'string',
    default: '',
    secret: true,
  },
  {
    key: 'LLM_MODEL',
    section: 'classifier',
    label: 'API model',
    description:
      'The model that classifies messages, as the API names it. With FreeLLMAPI, name one fast model, such as gpt-oss-120b: auto and auto:smart can pick one that takes over 40 seconds.',
    type: 'string',
    default: '',
  },
  {
    key: 'LLM_TIMEOUT_MS',
    section: 'classifier',
    label: 'API timeout (ms)',
    description: 'How long to wait for the API before the local fallback takes over.',
    type: 'int',
    default: '45000',
    min: 1,
  },
  {
    key: 'LLM_FALLBACK',
    section: 'classifier',
    label: 'Local fallback',
    description:
      'Ask the Ollama model below when the API fails, is rate limited or gives an unusable answer. Without it, that message goes through unmoderated.',
    type: 'bool',
    default: '1',
  },
  {
    key: 'OLLAMA_HOST',
    section: 'classifier',
    label: 'Ollama host',
    description:
      'Docker Compose and a local Ollama both use this loopback address.',
    type: 'string',
    default: 'http://127.0.0.1:11434',
  },
  {
    key: 'OLLAMA_MODEL',
    section: 'classifier',
    label: 'Ollama model',
    description:
      'The local model that classifies messages against the policy, or stands in when the API fails.',
    type: 'string',
    default: 'llama3.2:3b',
  },
  {
    key: 'RULE_PROPOSER_MODEL',
    section: 'classifier',
    label: 'Rule suggestion model',
    description:
      'Ollama model that writes a rule from the messages you reviewed. It only runs when you ask, so pick a larger one, such as a 7B: a 3B model writes poor rules. Leave blank to use the classifier model. An API writes rules with its own model, and this one stands in when it fails.',
    type: 'string',
    default: '',
  },
  {
    key: 'RULE_PROPOSER_TIMEOUT_MS',
    section: 'classifier',
    label: 'Rule suggestion timeout (ms)',
    description: 'How long to wait for the model, local or API, to write a rule before giving up.',
    type: 'int',
    default: '300000',
    min: 1,
  },
  {
    key: 'CLASSIFIER_TIMEOUT_MS',
    section: 'classifier',
    label: 'Classifier timeout (ms)',
    description: 'How long to wait for a classification before failing open. An API has its own timeout, and this one applies to the local fallback.',
    type: 'int',
    default: '90000',
    min: 1,
  },
  {
    key: 'CLASSIFIER_HISTORY_LIMIT',
    section: 'classifier',
    label: 'History limit',
    description: 'Number of prior messages included as conversation context.',
    type: 'int',
    default: '10',
    min: 0,
  },
  {
    key: 'REMOVED_CONTEXT_WINDOW_MS',
    section: 'classifier',
    label: 'Removal context window (ms)',
    description: 'How long a removed message keeps shaping how the contact\'s next messages are judged. After this, it is just an earlier message.',
    type: 'int',
    default: '600000',
    min: 0,
  },
  {
    key: 'CLASSIFIER_DEBUG',
    section: 'classifier',
    label: 'Debug mode',
    description: `Keep exactly what the model was sent and what it answered, to see in Activity why a message was judged the way it was. Covers new messages only, and keeps the last ${MAX_CLASSIFIER_TRACES}.`,
    type: 'bool',
    default: '0',
  },
  {
    key: 'WARNING_GENERATED',
    section: 'warning',
    label: 'Generate warnings',
    description: 'Experimental. Have the warning model write each warning in the contact\'s language, stating how many messages were removed and why, instead of using the fixed per-language wording. Falls back to the fixed wording if generation fails.',
    type: 'bool',
    default: '0',
  },
  {
    key: 'WARNING_MODEL',
    section: 'warning',
    label: 'Warning model',
    description: 'Ollama model that writes the warning reply. Leave blank to use the classifier model. An API writes warnings with its own model, and this one stands in when it fails.',
    type: 'string',
    default: '',
  },
  {
    key: 'WARNING_TIMEOUT_MS',
    section: 'warning',
    label: 'Warning timeout (ms)',
    description: 'How long to wait for each model call while generating a warning (language detection, then the warning itself) before falling back to the static message below.',
    type: 'int',
    default: '90000',
    min: 1,
  },
  {
    key: 'WARNING_TEMPERATURE',
    section: 'warning',
    label: 'Warning temperature',
    description: '0 = deterministic, higher = more varied phrasing.',
    type: 'float',
    default: '0.4',
    min: 0,
  },
  {
    key: 'WARNING_MAX_TOKENS',
    section: 'warning',
    label: 'Warning max tokens',
    description: 'Hard cap on tokens the warning model may generate. Stops a model stuck repeating itself long before the timeout; a normal warning needs well under 100.',
    type: 'int',
    default: '150',
    min: 1,
  },
  {
    key: 'WARNING_REPEAT_PENALTY',
    section: 'warning',
    label: 'Warning repeat penalty',
    description: 'Discourages the warning model from repeating itself. 1 = off; values around 1.1 suit most models.',
    type: 'float',
    default: '1.1',
    min: 1,
  },
  {
    key: 'WARNING_MAX_LENGTH',
    section: 'warning',
    label: 'Warning max length',
    description: 'Longest generated warning that will be sent, in characters. A longer one is never cut short: the static fallback message is sent instead.',
    type: 'int',
    default: '500',
    min: 1,
  },
  {
    key: 'WARNING_MESSAGE',
    section: 'warning',
    label: 'Fallback warning message',
    description: 'Sent to a contact only if the generated warning fails open (model unreachable, timeout, empty response).',
    type: 'string',
    default: "That message was removed for violating this chat's policy.",
    required: true,
  },
  {
    key: 'STRIKE_THRESHOLD',
    section: 'strikes',
    label: 'Strike threshold',
    description: 'Strikes before a block is triggered.',
    type: 'int',
    default: '3',
    min: 1,
  },
  {
    key: 'STRIKE_COOLDOWN_MS',
    section: 'strikes',
    label: 'Strike cooldown (ms)',
    description:
      'After a contact is warned, further flagged messages within this window are still deleted but add no strike and send no new warning, so a contact who sends one violation across several messages is not struck once per message. 0 disables it. Default: 5 min.',
    type: 'int',
    default: String(DEFAULT_STRIKE_COOLDOWN_MS),
    min: 0,
  },
  {
    key: 'STRIKE_DECAY_MS',
    section: 'strikes',
    label: 'Strike decay (ms)',
    description:
      'One message strike and one call strike are forgiven for every full window since the contact last earned one. Clean messages and answered calls never erase strikes. 0 disables decay. Default: 24h.',
    type: 'int',
    default: String(DEFAULT_STRIKE_DECAY_MS),
    min: 0,
  },
  {
    key: 'BLOCK_DURATION_MS',
    section: 'strikes',
    label: 'Block duration (ms)',
    description: 'Block length before auto-unblock is scheduled. Default: 24h.',
    type: 'int',
    default: String(24 * 60 * 60 * 1000),
    min: 1,
  },
  {
    key: 'BLOCK_BACKOFF',
    section: 'strikes',
    label: 'Growing blocks',
    description:
      'Lengthen the block each time the same contact is blocked again, instead of always using the fixed block duration above. A contact who stays clear of blocks for the reset window starts over at the first step.',
    type: 'bool',
    default: '0',
  },
  {
    key: 'BLOCK_BACKOFF_BASE_MS',
    section: 'strikes',
    label: 'Backoff first block (ms)',
    description: 'Length of the first block when growing blocks are on. Default: 3h.',
    type: 'int',
    default: String(3 * 60 * 60 * 1000),
    min: 1,
  },
  {
    key: 'BLOCK_BACKOFF_FACTOR',
    section: 'strikes',
    label: 'Backoff factor',
    description: 'Each repeat block lasts this many times as long as the previous one. Default: 2 (3h, 6h, 12h, 24h...).',
    type: 'float',
    default: '2',
    min: 1,
  },
  {
    key: 'BLOCK_BACKOFF_MAX_MS',
    section: 'strikes',
    label: 'Global backoff cap (ms)',
    description: 'Global cap for the base length of a growing block, before jitter. A contact can override this from its details. Default: 7 days.',
    type: 'int',
    default: String(DEFAULT_BACKOFF_WEEK_MS),
    min: 1,
  },
  {
    key: 'BLOCK_BACKOFF_RESET_MS',
    section: 'strikes',
    label: 'Backoff reset (ms)',
    description: 'Time a contact must go without being blocked, counted from the end of their last block, before the next block starts over at the first step. Default: 7 days.',
    type: 'int',
    default: String(DEFAULT_BACKOFF_WEEK_MS),
    min: 1,
  },
  {
    key: 'BLOCK_JITTER_MS',
    section: 'strikes',
    label: 'Block jitter (ms)',
    description: '+/- randomization applied to the block duration; capped at a quarter of it when growing blocks are on. Default: 4h.',
    type: 'int',
    default: String(4 * 60 * 60 * 1000),
    min: 0,
  },
  {
    key: 'UNBLOCK_POLL_INTERVAL_MS',
    section: 'strikes',
    label: 'Unblock poll interval (ms)',
    description: 'How often the unblock scheduler checks for expired blocks.',
    type: 'int',
    default: String(2 * 60 * 1000),
    min: 1,
  },
  {
    key: 'BUFFER_WINDOW_MS',
    section: 'strikes',
    label: 'Buffer window (ms)',
    description: 'Debounce window messages are buffered for before classification.',
    type: 'int',
    default: '7000',
    min: 0,
  },
  {
    key: 'NUISANCE_CALL_THRESHOLD',
    section: 'calls',
    label: 'Nuisance call threshold',
    description: 'Unanswered calls tolerated before further calls from that contact are treated as harassment. Overridable per contact.',
    type: 'int',
    default: '2',
    min: 0,
  },
  {
    key: 'UNANSWERED_CALL_DECAY_MS',
    section: 'calls',
    label: 'Unanswered call decay (ms)',
    description:
      'One unanswered call is forgotten for every full window since the contact last called without being answered, so a contact calling once a day never reaches the threshold. Answering a call still clears the count at once. 0 disables decay. Default: 24h.',
    type: 'int',
    default: String(DEFAULT_STRIKE_DECAY_MS),
    min: 0,
  },
  {
    key: 'NUISANCE_CALL_STRIKE_THRESHOLD',
    section: 'calls',
    label: 'Nuisance call strike threshold',
    description: 'Nuisance-flagged calls before a block is triggered — independent from the message strike threshold.',
    type: 'int',
    default: '3',
    min: 1,
  },
  {
    key: 'NUISANCE_CALL_AUTO_REJECT',
    section: 'calls',
    label: 'Auto-reject nuisance calls',
    description: 'Reject the call itself once it crosses the threshold, in addition to sending the warning. Turn off to only ever send the warning and let the call keep ringing.',
    type: 'bool',
    default: '1',
  },
  {
    key: 'NUISANCE_CALL_WARNING_MESSAGE',
    section: 'calls',
    label: 'Nuisance call fallback warning',
    description: "Sent instead of a generated, same-language warning when generation fails or the contact has no recent messages to match a language from. {strikes} and {threshold} are replaced with the contact's current call-strike count and NUISANCE_CALL_STRIKE_THRESHOLD.",
    type: 'string',
    default: "Please stop calling repeatedly without a reply — this is strike {strikes} of {threshold}. Further calls may result in you being blocked.",
    required: true,
  },
  {
    key: 'ALERT_NTFY_URL',
    section: 'general',
    label: 'Disconnection alerts (ntfy URL)',
    description: 'Optional ntfy topic, for a notification on your phone when WhatsApp stops being moderated and when it is back. It holds no message or contact details, but pick a topic name nobody could guess. Saving sends a test.',
    type: 'string',
    default: '',
  },
];

const SETTINGS_BY_KEY = new Map(SETTINGS.map((def) => [def.key, def]));

function validateValue(def: SettingDef, raw: string): string | undefined {
  if (def.type === 'string') {
    if (def.required && raw.trim() === '') return `${def.label} must not be empty`;
    if (def.options && !def.options.includes(raw)) return `${def.label} must be one of: ${def.options.join(', ')}`;
    return undefined;
  }
  if (def.type === 'bool') {
    return raw === '0' || raw === '1' ? undefined : `${def.label} must be "0" or "1"`;
  }
  const num = Number(raw);
  if (raw.trim() === '' || Number.isNaN(num) || !Number.isFinite(num)) return `${def.label} must be a number`;
  if (def.type === 'int' && !Number.isInteger(num)) return `${def.label} must be an integer`;
  if (def.min !== undefined && num < def.min) return `${def.label} must be at least ${def.min}`;
  return undefined;
}

// Falls back to "no row" (letting callers use the manifest default) rather
// than throwing, on the rare chance the DB read itself fails (locked file,
// corruption) — this sits under classifyMessage/generateWarningMessage's
// documented fail-open contract, so a config-read hiccup must not become an
// uncaught exception that aborts the rest of a burst mid-processing.
function readRow(key: string): SettingRecord | undefined {
  try {
    return getOrm().select().from(settings).where(eq(settings.key, key)).get();
  } catch (err) {
    logger.error({ key, error: err instanceof Error ? err.message : String(err) }, 'settings read failed; falling back to default');
    return undefined;
  }
}

/**
 * Raw key/value access, independent of the tunables manifest below — for
 * callers (policy.ts) that manage their own settings-table key outside of
 * SETTINGS, such as the free-text global policy.
 */
export function getRawValue(key: string): string | undefined {
  return readRow(key)?.value;
}

export function setRawValue(key: string, value: string): void {
  getOrm()
    .insert(settings)
    .values({ key, value, updated_at: Date.now() })
    .onConflictDoUpdate({ target: settings.key, set: { value: excluded(settings.value), updated_at: excluded(settings.updated_at) } })
    .run();
}

/** Stores a value only when the key has no row yet, so an existing one is never overwritten. */
export function insertRawValueIfAbsent(key: string, value: string): void {
  getOrm().insert(settings).values({ key, value, updated_at: Date.now() }).onConflictDoNothing({ target: settings.key }).run();
}

/**
 * A manifest setting's current value — the DB row if one exists, otherwise
 * its hardcoded default. Throws on a key not in SETTINGS: every call site
 * should be reading a key that's actually part of the tunables manifest,
 * so an unknown key here is a programming error, not a fallible lookup.
 */
export function getRawSetting(key: string): string {
  const def = SETTINGS_BY_KEY.get(key);
  if (!def) throw new Error(`unknown setting: ${key}`);
  return getRawValue(key) ?? def.default;
}

export function getNumberSetting(key: string): number {
  return Number(getRawSetting(key));
}

export function getBoolSetting(key: string): boolean {
  return getRawSetting(key) === '1';
}

export interface SettingView {
  key: string;
  section: SettingSection;
  label: string;
  description: string;
  type: SettingType;
  value: string;
  default: string;
  // Surfaced so the web control app can mirror validateValue()'s own
  // constraints client-side (an inline check before the round-trip, not a
  // replacement for it) instead of only finding out a value was rejected
  // after submitting it.
  min?: number;
  required?: boolean;
  options?: readonly string[];
  secret?: boolean;
}

function viewValue(def: SettingDef, value: string): string {
  return def.secret && value !== '' ? SECRET_MASK : value;
}

export function listSettings(): SettingView[] {
  const rows = getOrm().select({ key: settings.key, value: settings.value }).from(settings).all();
  const values = new Map(rows.map((row) => [row.key, row.value]));
  return SETTINGS.map((def) => ({
    key: def.key,
    section: def.section,
    label: def.label,
    description: def.description,
    type: def.type,
    value: viewValue(def, values.get(def.key) ?? def.default),
    default: def.default,
    min: def.min,
    required: def.required,
    options: def.options,
    secret: def.secret,
  }));
}

function serverOrigin(url: string): string | null {
  return URL.canParse(url) ? new URL(url).origin : null;
}

// A key belongs to the server it was entered for: following a changed URL would hand it to whoever runs the new address.
function forgetKeyOfPreviousServer(previousUrl: string, nextUrl: string): void {
  if (previousUrl.trim() === '' || serverOrigin(previousUrl) === serverOrigin(nextUrl)) return;
  setRawValue('LLM_API_KEY', '');
}

/**
 * Validates against the manifest and persists a tunable. Fails closed on an
 * unknown key or a value that doesn't match the declared type, rather than
 * silently storing something the classifier/pipeline would later choke on.
 */
export function setSetting(key: string, value: string): { ok: true } | { ok: false; error: string } {
  const def = SETTINGS_BY_KEY.get(key);
  if (!def) return { ok: false, error: `unknown setting: ${key}` };

  // The browser only ever holds the mask, so sending it back means "unchanged".
  if (def.secret && value === SECRET_MASK) return { ok: true };

  const error = validateValue(def, value);
  if (error) return { ok: false, error };

  if (key === 'LLM_BASE_URL') forgetKeyOfPreviousServer(getRawSetting(key), value);
  setRawValue(key, value);
  emitControlEvent('settings');
  return { ok: true };
}

/**
 * One-time carry-over for anyone upgrading from a version where SHADOW_MODE
 * was a process-env flag (checked once at startup, `=== '1'`) rather than a
 * settings-store tunable. Call this *before* ensureDefaultsSeeded() — it
 * only acts when SHADOW_MODE has no row yet, so ensureDefaultsSeeded's own
 * hardcoded-default seed would otherwise win the race and this becomes a
 * silent no-op. Without this, an operator who had already verified real
 * traffic and set SHADOW_MODE=0 in their old .env would have that
 * moderation actually running silently revert to log-only after upgrading,
 * with nothing in the logs calling out why.
 */
export function migrateShadowModeFromEnv(): void {
  const raw = process.env.SHADOW_MODE;
  if (raw === undefined) return;
  if (getRawValue('SHADOW_MODE') !== undefined) return;
  // Matches the old env-var contract exactly: only the literal string '1'
  // meant "shadow mode on," any other value meant off.
  setRawValue('SHADOW_MODE', raw === '1' ? '1' : '0');
}

/**
 * Seeds every manifest key with its hardcoded default the first time it's
 * ever read (i.e. it has no row yet). Idempotent and safe to call on every
 * startup — a no-op once a key has a row, whether from this seeding or a
 * later web-UI edit. Call migrateShadowModeFromEnv() first (see its own
 * doc comment) so SHADOW_MODE's carry-over isn't raced by this function's
 * own hardcoded default for that same key.
 */
export function ensureDefaultsSeeded(): void {
  const now = Date.now();
  getOrm()
    .insert(settings)
    .values(SETTINGS.map((def) => ({ key: def.key, value: def.default, updated_at: now })))
    .onConflictDoNothing({ target: settings.key })
    .run();
}

const LEGACY_BOOL_VALUES = new Map([
  ['true', '1'],
  ['false', '0'],
]);

/**
 * Rewrites bool settings stored as 'true'/'false' to '1'/'0'.
 * NUISANCE_CALL_AUTO_REJECT was once seeded as 'true', which getBoolSetting
 * never accepted and validateValue rejects, so an existing database shows
 * that switch off and never auto-rejects. The seeded value expressed the
 * intended default (on), so it is carried over as such.
 */
export function normalizeLegacyBoolSettings(): void {
  for (const def of SETTINGS) {
    if (def.type !== 'bool') continue;
    const current = getRawValue(def.key);
    const normalized = current === undefined ? undefined : LEGACY_BOOL_VALUES.get(current);
    if (normalized === undefined) continue;
    setRawValue(def.key, normalized);
    logger.info({ key: def.key, from: current, to: normalized }, 'normalized a legacy boolean setting value');
  }
}
