import type { Setting } from '@/lib/types';

const HOUR_MS = 60 * 60 * 1000;

function setting(definition: Omit<Setting, 'value'> & { value?: string }): Setting {
  return { value: definition.default, ...definition };
}

// Mirrors SETTINGS in src/store/settings.ts; the demo has no server to ask, so a change there needs the same change here.
export const DEMO_SETTINGS: Setting[] = [
  setting({
    key: 'SHADOW_MODE',
    section: 'general',
    label: 'Shadow mode',
    description: 'Classify and log every message without deleting, warning, or blocking. Review the activity log before turning this off.',
    type: 'bool',
    default: '1',
    value: '0',
  }),
  setting({
    key: 'MISSED_MESSAGE_MAX_AGE_MS',
    section: 'general',
    label: 'Catch-up window (ms)',
    description:
      'Messages that arrive while WhatsApp is disconnected are moderated once it is back, unless they are older than this. 0 leaves all of them alone. Default: 24h.',
    type: 'int',
    default: String(24 * HOUR_MS),
    min: 0,
  }),
  setting({
    key: 'USER_NAMES',
    section: 'classifier',
    label: 'Your name',
    description:
      'Names and nicknames your contacts use for you, separated by commas, so the model knows a message is aimed at you and not at someone else. Left blank, your WhatsApp profile name is used.',
    type: 'string',
    default: '',
  }),
  setting({
    key: 'LLM_PROVIDER',
    section: 'classifier',
    label: 'LLM provider',
    description:
      'Ollama runs the model on your own machine. An API (FreeLLMAPI, OpenRouter, vLLM, OpenAI...) can offer far stronger models, but receives every classified message and recent conversation, so only choose one you trust with these chats.',
    type: 'string',
    default: 'ollama',
    options: ['ollama', 'openai'],
  }),
  setting({
    key: 'LLM_BASE_URL',
    section: 'classifier',
    label: 'API base URL',
    description:
      'The OpenAI-compatible address that serves /chat/completions, e.g. https://openrouter.ai/api/v1. Moving it to another server clears the saved key.',
    type: 'string',
    default: '',
  }),
  setting({
    key: 'LLM_API_KEY',
    section: 'classifier',
    label: 'API key',
    description:
      'Sent as a bearer token to the API above. Stored in the local database and never shown again once saved. Leave blank for a server that needs none.',
    type: 'string',
    default: '',
    secret: true,
  }),
  setting({
    key: 'LLM_MODEL',
    section: 'classifier',
    label: 'API model',
    description:
      'The model that classifies messages, as the API names it. With FreeLLMAPI, name one fast model, such as gpt-oss-120b: auto and auto:smart can pick one that takes over 40 seconds.',
    type: 'string',
    default: '',
  }),
  setting({
    key: 'LLM_TIMEOUT_MS',
    section: 'classifier',
    label: 'API timeout (ms)',
    description: 'How long to wait for the API before the local fallback takes over.',
    type: 'int',
    default: '45000',
    min: 1,
  }),
  setting({
    key: 'LLM_FALLBACK',
    section: 'classifier',
    label: 'Local fallback',
    description:
      'Ask the Ollama model below when the API fails, is rate limited or gives an unusable answer. Without it, that message goes through unmoderated.',
    type: 'bool',
    default: '1',
  }),
  setting({
    key: 'OLLAMA_HOST',
    section: 'classifier',
    label: 'Ollama host',
    description:
      'Docker Compose and a local Ollama both use this loopback address.',
    type: 'string',
    default: 'http://127.0.0.1:11434',
  }),
  setting({
    key: 'OLLAMA_MODEL',
    section: 'classifier',
    label: 'Ollama model',
    description:
      'The local model that classifies messages against the policy, or stands in when the API fails.',
    type: 'string',
    default: 'llama3.2:3b',
  }),
  setting({
    key: 'RULE_PROPOSER_MODEL',
    section: 'classifier',
    label: 'Rule suggestion model',
    description:
      'Ollama model that writes a rule from the messages you reviewed. It only runs when you ask, so pick a larger one, such as a 7B: a 3B model writes poor rules. Leave blank to use the classifier model. An API writes rules with its own model, and this one stands in when it fails.',
    type: 'string',
    default: '',
  }),
  setting({
    key: 'RULE_PROPOSER_TIMEOUT_MS',
    section: 'classifier',
    label: 'Rule suggestion timeout (ms)',
    description: 'How long to wait for the model, local or API, to write a rule before giving up.',
    type: 'int',
    default: '300000',
    min: 1,
  }),
  setting({
    key: 'CLASSIFIER_TIMEOUT_MS',
    section: 'classifier',
    label: 'Classifier timeout (ms)',
    description: 'How long to wait for a classification before failing open. An API has its own timeout, and this one applies to the local fallback.',
    type: 'int',
    default: '90000',
    min: 1,
  }),
  setting({
    key: 'CLASSIFIER_HISTORY_LIMIT',
    section: 'classifier',
    label: 'History limit',
    description: 'Number of prior messages included as conversation context.',
    type: 'int',
    default: '10',
    min: 0,
  }),
  setting({
    key: 'REMOVED_CONTEXT_WINDOW_MS',
    section: 'classifier',
    label: 'Removal context window (ms)',
    description: 'How long a removed message keeps shaping how the contact\'s next messages are judged. After this, it is just an earlier message.',
    type: 'int',
    default: '600000',
    min: 0,
  }),
  setting({
    key: 'CLASSIFIER_DEBUG',
    section: 'classifier',
    label: 'Debug mode',
    description:
      'Keep exactly what the model was sent and what it answered, to see in Activity why a message was judged the way it was. Covers new messages only, and keeps the last 500.',
    type: 'bool',
    default: '0',
  }),
  setting({
    key: 'WARNING_GENERATED',
    section: 'warning',
    label: 'Generate warnings',
    description: "Experimental. Have the warning model write each warning in the contact's language, stating how many messages were removed and why, instead of using the fixed per-language wording. Falls back to the fixed wording if generation fails.",
    type: 'bool',
    default: '0',
  }),
  setting({
    key: 'WARNING_MODEL',
    section: 'warning',
    label: 'Warning model',
    description: 'Ollama model that writes the warning reply. Leave blank to use the classifier model. An API writes warnings with its own model, and this one stands in when it fails.',
    type: 'string',
    default: '',
  }),
  setting({
    key: 'WARNING_TIMEOUT_MS',
    section: 'warning',
    label: 'Warning timeout (ms)',
    description: 'How long to wait for each model call while generating a warning (language detection, then the warning itself) before falling back to the static message below.',
    type: 'int',
    default: '90000',
    min: 1,
  }),
  setting({ key: 'WARNING_TEMPERATURE', section: 'warning', label: 'Warning temperature', description: '0 = deterministic, higher = more varied phrasing.', type: 'float', default: '0.4', min: 0 }),
  setting({
    key: 'WARNING_MAX_TOKENS',
    section: 'warning',
    label: 'Warning max tokens',
    description: 'Hard cap on tokens the warning model may generate. Stops a model stuck repeating itself long before the timeout; a normal warning needs well under 100.',
    type: 'int',
    default: '150',
    min: 1,
  }),
  setting({
    key: 'WARNING_REPEAT_PENALTY',
    section: 'warning',
    label: 'Warning repeat penalty',
    description: 'Discourages the warning model from repeating itself. 1 = off; values around 1.1 suit most models.',
    type: 'float',
    default: '1.1',
    min: 1,
  }),
  setting({
    key: 'WARNING_MAX_LENGTH',
    section: 'warning',
    label: 'Warning max length',
    description: 'Longest generated warning that will be sent, in characters. A longer one is never cut short: the static fallback message is sent instead.',
    type: 'int',
    default: '500',
    min: 1,
  }),
  setting({
    key: 'WARNING_MESSAGE',
    section: 'warning',
    label: 'Fallback warning message',
    description: 'Sent to a contact only if the generated warning fails open (model unreachable, timeout, empty response).',
    type: 'string',
    default: "That message was removed for violating this chat's policy.",
    required: true,
  }),
  setting({ key: 'STRIKE_THRESHOLD', section: 'strikes', label: 'Strike threshold', description: 'Strikes before a block is triggered.', type: 'int', default: '3', min: 1 }),
  setting({
    key: 'STRIKE_COOLDOWN_MS',
    section: 'strikes',
    label: 'Strike cooldown (ms)',
    description:
      'After a contact is warned, further flagged messages within this window are still deleted but add no strike and send no new warning, so a contact who sends one violation across several messages is not struck once per message. 0 disables it. Default: 5 min.',
    type: 'int',
    default: String(5 * 60 * 1000),
    min: 0,
  }),
  setting({
    key: 'STRIKE_DECAY_MS',
    section: 'strikes',
    label: 'Strike decay (ms)',
    description:
      'One message strike and one call strike are forgiven for every full window since the contact last earned one. Clean messages and answered calls never erase strikes. 0 disables decay. Default: 24h.',
    type: 'int',
    default: String(24 * HOUR_MS),
    min: 0,
  }),
  setting({
    key: 'BLOCK_DURATION_MS',
    section: 'strikes',
    label: 'Block duration (ms)',
    description: 'Block length before auto-unblock is scheduled. Default: 24h.',
    type: 'int',
    default: String(24 * HOUR_MS),
    min: 1,
  }),
  setting({
    key: 'BLOCK_BACKOFF',
    section: 'strikes',
    label: 'Growing blocks',
    description:
      'Lengthen the block each time the same contact is blocked again, instead of always using the fixed block duration above. A contact who stays clear of blocks for the reset window starts over at the first step.',
    type: 'bool',
    default: '0',
  }),
  setting({
    key: 'BLOCK_BACKOFF_BASE_MS',
    section: 'strikes',
    label: 'Backoff first block (ms)',
    description: 'Length of the first block when growing blocks are on. Default: 3h.',
    type: 'int',
    default: String(3 * HOUR_MS),
    min: 1,
  }),
  setting({
    key: 'BLOCK_BACKOFF_FACTOR',
    section: 'strikes',
    label: 'Backoff factor',
    description: 'Each repeat block lasts this many times as long as the previous one. Default: 2 (3h, 6h, 12h, 24h...).',
    type: 'float',
    default: '2',
    min: 1,
  }),
  setting({
    key: 'BLOCK_BACKOFF_MAX_MS',
    section: 'strikes',
    label: 'Global backoff cap (ms)',
    description: 'Global cap for the base length of a growing block, before jitter. A contact can override this from its details. Default: 7 days.',
    type: 'int',
    default: String(7 * 24 * HOUR_MS),
    min: 1,
  }),
  setting({
    key: 'BLOCK_BACKOFF_RESET_MS',
    section: 'strikes',
    label: 'Backoff reset (ms)',
    description: 'Time a contact must go without being blocked, counted from the end of their last block, before the next block starts over at the first step. Default: 7 days.',
    type: 'int',
    default: String(7 * 24 * HOUR_MS),
    min: 1,
  }),
  setting({
    key: 'BLOCK_JITTER_MS',
    section: 'strikes',
    label: 'Block jitter (ms)',
    description: '+/- randomization applied to the block duration; capped at a quarter of it when growing blocks are on. Default: 4h.',
    type: 'int',
    default: String(4 * HOUR_MS),
    min: 0,
  }),
  setting({
    key: 'UNBLOCK_POLL_INTERVAL_MS',
    section: 'strikes',
    label: 'Unblock poll interval (ms)',
    description: 'How often the unblock scheduler checks for expired blocks.',
    type: 'int',
    default: String(2 * 60 * 1000),
    min: 1,
  }),
  setting({
    key: 'BUFFER_WINDOW_MS',
    section: 'strikes',
    label: 'Buffer window (ms)',
    description: 'Debounce window messages are buffered for before classification.',
    type: 'int',
    default: '7000',
    min: 0,
  }),
  setting({
    key: 'NUISANCE_CALL_THRESHOLD',
    section: 'calls',
    label: 'Nuisance call threshold',
    description: 'Unanswered calls tolerated before further calls from that contact are treated as harassment. Overridable per contact.',
    type: 'int',
    default: '2',
    min: 0,
  }),
  setting({
    key: 'UNANSWERED_CALL_DECAY_MS',
    section: 'calls',
    label: 'Unanswered call decay (ms)',
    description:
      'One unanswered call is forgotten for every full window since the contact last called without being answered, so a contact calling once a day never reaches the threshold. Answering a call still clears the count at once. 0 disables decay. Default: 24h.',
    type: 'int',
    default: String(24 * HOUR_MS),
    min: 0,
  }),
  setting({
    key: 'NUISANCE_CALL_STRIKE_THRESHOLD',
    section: 'calls',
    label: 'Nuisance call strike threshold',
    description: 'Nuisance-flagged calls before a block is triggered — independent from the message strike threshold.',
    type: 'int',
    default: '3',
    min: 1,
  }),
  setting({
    key: 'NUISANCE_CALL_AUTO_REJECT',
    section: 'calls',
    label: 'Auto-reject nuisance calls',
    description: 'Reject the call itself once it crosses the threshold, in addition to sending the warning. Turn off to only ever send the warning and let the call keep ringing.',
    type: 'bool',
    default: '1',
  }),
  setting({
    key: 'NUISANCE_CALL_WARNING_MESSAGE',
    section: 'calls',
    label: 'Nuisance call fallback warning',
    description:
      "Sent instead of a generated, same-language warning when generation fails or the contact has no recent messages to match a language from. {strikes} and {threshold} are replaced with the contact's current call-strike count and NUISANCE_CALL_STRIKE_THRESHOLD.",
    type: 'string',
    default: 'Please stop calling repeatedly without a reply — this is strike {strikes} of {threshold}. Further calls may result in you being blocked.',
    required: true,
  }),
  setting({
    key: 'ALERT_NTFY_URL',
    section: 'general',
    label: 'Disconnection alerts (ntfy URL)',
    description: 'Optional ntfy topic, for a notification on your phone when WhatsApp stops being moderated and when it is back. It holds no message or contact details, but pick a topic name nobody could guess. Saving sends a test.',
    type: 'string',
    default: '',
  }),
];

export const DEMO_POLICY_TEXT = `Protect me from unwanted contact. Flag a message when the contact:
- sends unsolicited promotions, get-rich-quick offers, or cryptocurrency pitches (spam)
- impersonates a bank, tax office, delivery service, relative or recruiter to get money or personal details (scam)
- keeps messaging after being asked to stop, threatens, insults or tries to intimidate me (harassment)
- keeps pressuring me about something I already declined (unwanted contact)

Leave alone: friends and family, colleagues, shops I have ordered from, and ordinary back-and-forth. Teasing between close friends is banter, not harassment. Messages written in French or English are both fine.`;

export function validateSettingValue(definition: Setting, raw: string): string | undefined {
  if (definition.type === 'bool') return raw === '0' || raw === '1' ? undefined : `${definition.key} must be 0 or 1`;
  if (definition.type === 'string') {
    if (definition.required && raw.trim() === '') return `${definition.key} must not be blank`;
    if (definition.options && !definition.options.includes(raw)) return `${definition.key} must be one of: ${definition.options.join(', ')}`;
    return undefined;
  }
  const parsed = Number(raw);
  if (raw.trim() === '' || !Number.isFinite(parsed)) return `${definition.key} must be a number`;
  if (definition.type === 'int' && !Number.isInteger(parsed)) return `${definition.key} must be a whole number`;
  if (definition.min !== undefined && parsed < definition.min) return `${definition.key} must be at least ${definition.min}`;
  return undefined;
}
