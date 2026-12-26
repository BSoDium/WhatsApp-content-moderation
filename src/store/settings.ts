import { createLogger } from '../cli/logger.ts';
import { eq } from 'drizzle-orm';
import { atomically } from './atomically.ts';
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
    description: 'A safe way to try things out: messages are checked and logged, but nothing is removed and nobody is warned or blocked.',
    type: 'bool',
    default: '1',
  },
  {
    key: 'MISSED_MESSAGE_MAX_AGE_MS',
    section: 'general',
    label: 'Catch-up period',
    description:
      'Messages that arrive while WhatsApp is disconnected are checked once it is back, unless they are older than this. 0 leaves them all alone.',
    type: 'int',
    default: String(DEFAULT_MISSED_MESSAGE_MAX_AGE_MS),
    min: 0,
  },
  {
    key: 'USER_NAMES',
    section: 'classifier',
    label: 'Your name',
    description:
      'What your contacts call you, nicknames included, separated by commas. It helps tell whether a message is aimed at you. Left blank, your WhatsApp name is used.',
    type: 'string',
    default: '',
  },
  {
    key: 'LLM_PROVIDER',
    section: 'classifier',
    label: 'Where messages are checked',
    description:
      'On this machine, messages stay with you. An online service can use a far stronger model, but receives every checked message and the recent conversation, so only pick one you trust with these chats.',
    type: 'string',
    default: 'ollama',
    options: ['ollama', 'openai'],
  },
  {
    key: 'LLM_BASE_URL',
    section: 'classifier',
    label: 'API address',
    description:
      'The address your service gives for OpenAI-compatible apps, often ending in /v1. Moving to another server clears the saved key.',
    type: 'string',
    default: '',
  },
  {
    key: 'LLM_API_KEY',
    section: 'classifier',
    label: 'API key',
    description:
      'Never shown again once saved. Leave blank if the service needs none.',
    type: 'string',
    default: '',
    secret: true,
  },
  {
    key: 'LLM_MODEL',
    section: 'classifier',
    label: 'Models',
    description:
      'Each message goes to the first model. If it gives no answer, the next one is asked. Free plans limit each model per day, so three or four is a good number.',
    type: 'string',
    default: '',
  },
  {
    key: 'LLM_BACKUP_MODELS',
    section: 'classifier',
    label: 'Backup models',
    description:
      'Asked in this order when the first model gives no answer. Separated by commas.',
    type: 'string',
    default: '',
  },
  {
    key: 'LLM_TIMEOUT_MS',
    section: 'classifier',
    label: 'API time limit',
    description:
      'How long to wait for an answer, shared by all the models in your list.',
    type: 'int',
    default: '45000',
    min: 1,
  },
  {
    key: 'LLM_FALLBACK',
    section: 'classifier',
    label: 'Use this machine as the last backup',
    description:
      'Checks a message here when no model above answers. When off, that message goes through unchecked.',
    type: 'bool',
    default: '1',
  },
  {
    key: 'OLLAMA_HOST',
    section: 'classifier',
    label: 'Ollama address',
    description:
      'Where the local model runs. The default suits the standard setup.',
    type: 'string',
    default: 'http://127.0.0.1:11434',
  },
  {
    key: 'OLLAMA_MODEL',
    section: 'classifier',
    label: 'Local model',
    description:
      'The model that runs on this machine.',
    type: 'string',
    default: 'llama3.2:3b',
  },
  {
    key: 'RULE_PROPOSER_MODEL',
    section: 'classifier',
    label: 'Rule suggestion model',
    description:
      'The local model that writes a rule when you ask for one. Pick a larger one, such as a 7B: small models write poor rules. Leave blank to use the one that checks messages. An API uses its own model, and this one stands in when it fails.',
    type: 'string',
    default: '',
  },
  {
    key: 'RULE_PROPOSER_TIMEOUT_MS',
    section: 'classifier',
    label: 'Suggestion time limit',
    description: 'How long to wait for a suggested rule before giving up.',
    type: 'int',
    default: '300000',
    min: 1,
  },
  {
    key: 'CLASSIFIER_TIMEOUT_MS',
    section: 'classifier',
    label: 'Local time limit',
    description: 'How long to wait for the local model. After this, the message goes through unchecked.',
    type: 'int',
    default: '90000',
    min: 1,
  },
  {
    key: 'CLASSIFIER_HISTORY_LIMIT',
    section: 'classifier',
    label: 'Earlier messages to read',
    description: 'How many messages from before are read along, to make sense of a new one.',
    type: 'int',
    default: '10',
    min: 0,
  },
  {
    key: 'REMOVED_CONTEXT_WINDOW_MS',
    section: 'classifier',
    label: 'Removals count for',
    description: 'How long a removed message makes the next ones from that contact look more suspicious. After this, it is just an earlier message.',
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
    label: 'Let the AI write warnings',
    description: 'Experimental. Each warning says how many messages were removed and why, in the language of the contact. When off, a fixed text in their language is sent.',
    type: 'bool',
    default: '0',
  },
  {
    key: 'WARNING_MODEL',
    section: 'warning',
    label: 'Warning model',
    description: 'The local model that writes warnings. Leave blank to use the one that checks messages. An API uses its own model, and this one stands in when it fails.',
    type: 'string',
    default: '',
  },
  {
    key: 'WARNING_TIMEOUT_MS',
    section: 'warning',
    label: 'Writing time limit',
    description: 'How long the model may take for each step of a warning before the backup is sent.',
    type: 'int',
    default: '90000',
    min: 1,
  },
  {
    key: 'WARNING_TEMPERATURE',
    section: 'warning',
    label: 'Variety',
    description: '0 always words a warning the same way. Higher varies it more.',
    type: 'float',
    default: '0.4',
    min: 0,
  },
  {
    key: 'WARNING_MAX_TOKENS',
    section: 'warning',
    label: 'Longest answer, in tokens',
    description: 'Stops a model that keeps repeating itself. A normal warning needs well under 100.',
    type: 'int',
    default: '150',
    min: 1,
  },
  {
    key: 'WARNING_REPEAT_PENALTY',
    section: 'warning',
    label: 'Avoid repetition',
    description: '1 is off. Around 1.1 suits most models.',
    type: 'float',
    default: '1.1',
    min: 1,
  },
  {
    key: 'WARNING_MAX_LENGTH',
    section: 'warning',
    label: 'Longest warning, in characters',
    description: 'A longer one is never cut short: the backup is sent instead.',
    type: 'int',
    default: '500',
    min: 1,
  },
  {
    key: 'WARNING_MESSAGE',
    section: 'warning',
    label: 'Backup warning',
    description: 'Sent when a warning in the language of the contact can\'t be written.',
    type: 'string',
    default: "That message was removed for violating this chat's policy.",
    required: true,
  },
  {
    key: 'STRIKE_THRESHOLD',
    section: 'strikes',
    label: 'Strikes before a block',
    description: 'A contact usually gets one strike each time a message of theirs is removed.',
    type: 'int',
    default: '3',
    min: 1,
  },
  {
    key: 'STRIKE_COOLDOWN_MS',
    section: 'strikes',
    label: 'Strike pause',
    description:
      'After a warning, more bad messages within this time are still removed, but add no strike and send no new warning. 0 turns it off.',
    type: 'int',
    default: String(DEFAULT_STRIKE_COOLDOWN_MS),
    min: 0,
  },
  {
    key: 'STRIKE_DECAY_MS',
    section: 'strikes',
    label: 'Strikes last',
    description:
      'A contact loses one strike each time this long passes without a new one. 0 keeps strikes forever.',
    type: 'int',
    default: String(DEFAULT_STRIKE_DECAY_MS),
    min: 0,
  },
  {
    key: 'BLOCK_DURATION_MS',
    section: 'strikes',
    label: 'Block length',
    description: 'Blocks end by themselves. The exact time varies a little on purpose, so that it looks less automatic to WhatsApp.',
    type: 'int',
    default: String(24 * 60 * 60 * 1000),
    min: 1,
  },
  {
    key: 'BLOCK_BACKOFF',
    section: 'strikes',
    label: 'Longer blocks each time',
    description:
      'Each new block of the same contact lasts longer than the one before.',
    type: 'bool',
    default: '0',
  },
  {
    key: 'BLOCK_BACKOFF_BASE_MS',
    section: 'strikes',
    label: 'First block length',
    description: 'How long the first block lasts, give or take a little. The next ones are longer.',
    type: 'int',
    default: String(3 * 60 * 60 * 1000),
    min: 1,
  },
  {
    key: 'BLOCK_BACKOFF_FACTOR',
    section: 'strikes',
    label: 'Each block is longer by',
    description: '2 means twice as long as the one before: 3, 6, 12, then 24 hours.',
    type: 'float',
    default: '2',
    min: 1,
  },
  {
    key: 'BLOCK_BACKOFF_MAX_MS',
    section: 'strikes',
    label: 'Longest block',
    description: 'The most a block can last when blocks get longer each time. You can set another limit for a single contact.',
    type: 'int',
    default: String(DEFAULT_BACKOFF_WEEK_MS),
    min: 1,
  },
  {
    key: 'BLOCK_BACKOFF_RESET_MS',
    section: 'strikes',
    label: 'Start over after',
    description: 'A contact who goes this long without a block gets the first block length again.',
    type: 'int',
    default: String(DEFAULT_BACKOFF_WEEK_MS),
    min: 1,
  },
  {
    key: 'BLOCK_JITTER_MS',
    section: 'strikes',
    label: 'End varies by',
    description: 'Ends blocks up to this much earlier or later, so that it looks less automatic to WhatsApp. Never more than a quarter of the block when blocks get longer each time.',
    type: 'int',
    default: String(4 * 60 * 60 * 1000),
    min: 0,
  },
  {
    key: 'UNBLOCK_POLL_INTERVAL_MS',
    section: 'strikes',
    label: 'Unblock check',
    description: 'How often the app checks whether a block has ended.',
    type: 'int',
    default: String(2 * 60 * 1000),
    min: 1,
  },
  {
    key: 'BUFFER_WINDOW_MS',
    section: 'strikes',
    label: 'Wait for more',
    description: 'How long to wait after a message for the next one, so that several sent in a row are checked together.',
    type: 'int',
    default: '7000',
    min: 0,
  },
  {
    key: 'NUISANCE_CALL_THRESHOLD',
    section: 'calls',
    label: 'Unanswered calls allowed',
    description: 'More calls than this without an answer count as a nuisance. You can set another limit for a single contact.',
    type: 'int',
    default: '2',
    min: 0,
  },
  {
    key: 'UNANSWERED_CALL_DECAY_MS',
    section: 'calls',
    label: 'Forget a call after',
    description:
      'One unanswered call is forgotten each time this long passes without a new one, so somebody who calls once a day never reaches the limit. Answering clears them all. 0 never forgets.',
    type: 'int',
    default: String(DEFAULT_STRIKE_DECAY_MS),
    min: 0,
  },
  {
    key: 'NUISANCE_CALL_STRIKE_THRESHOLD',
    section: 'calls',
    label: 'Call strikes before a block',
    description: 'Each nuisance call is one strike, counted separately from message strikes.',
    type: 'int',
    default: '3',
    min: 1,
  },
  {
    key: 'NUISANCE_CALL_AUTO_REJECT',
    section: 'calls',
    label: 'Reject nuisance calls',
    description: 'Hang up on calls past that limit and warn the contact. When off, the phone keeps ringing and they are only warned.',
    type: 'bool',
    default: '1',
  },
  {
    key: 'NUISANCE_CALL_WARNING_MESSAGE',
    section: 'calls',
    label: 'Backup call warning',
    description: 'Sent when a warning in the language of the contact can\'t be written. {strikes} and {threshold} become their call strikes and the number that leads to a block.',
    type: 'string',
    default: "Please stop calling repeatedly without a reply — this is strike {strikes} of {threshold}. Further calls may result in you being blocked.",
    required: true,
  },
  {
    key: 'ALERT_NTFY_URL',
    section: 'general',
    label: 'Alerts through ntfy',
    description: 'The address of an ntfy topic, to be notified when WhatsApp stops being moderated and when it is back. It holds no message or contact details, but pick a topic name nobody could guess. Saving sends a test.',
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
 * Stores the API models to ask, in order: the first as LLM_MODEL, the rest as
 * LLM_BACKUP_MODELS. Both or neither, since reordering the first model with
 * only one of them saved would lose it.
 */
export function setModelChain(models: string[]): { ok: true } | { ok: false; error: string } {
  if (models.some((name) => name.includes(','))) return { ok: false, error: 'a model name must not contain a comma' };
  const [first = '', ...backups] = new Set(models.map((name) => name.trim()).filter(Boolean));
  atomically(() => {
    setRawValue('LLM_MODEL', first);
    setRawValue('LLM_BACKUP_MODELS', backups.join(', '));
  });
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
