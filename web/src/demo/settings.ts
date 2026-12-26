import type { Setting } from '@/lib/types';
import { SELF_NAME } from './people';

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
    description: 'A safe way to try things out: messages are checked and logged, but nothing is removed and nobody is warned or blocked.',
    type: 'bool',
    default: '1',
    value: '0',
  }),
  setting({
    key: 'MISSED_MESSAGE_MAX_AGE_MS',
    section: 'general',
    label: 'Catch-up period',
    description:
      'Messages that arrive while WhatsApp is disconnected are checked once it is back, unless they are older than this. 0 leaves them all alone.',
    type: 'int',
    default: String(24 * HOUR_MS),
    min: 0,
  }),
  setting({
    key: 'USER_NAMES',
    section: 'classifier',
    label: 'Your name',
    description:
      'What your contacts call you, nicknames included, separated by commas. It helps tell whether a message is aimed at you. Left blank, your WhatsApp name is used.',
    type: 'string',
    default: '',
    value: SELF_NAME,
  }),
  setting({
    key: 'LLM_PROVIDER',
    section: 'classifier',
    label: 'Where messages are checked',
    description:
      'On your own machine, messages stay with you. Another service (FreeLLMAPI, OpenRouter, OpenAI...) can use a far stronger model, but receives every checked message and the recent conversation, so only pick one you trust with these chats.',
    type: 'string',
    default: 'ollama',
    options: ['ollama', 'openai'],
  }),
  setting({
    key: 'LLM_BASE_URL',
    section: 'classifier',
    label: 'API address',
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
      'Stored on this server and never shown again once saved. Leave blank if the API needs none.',
    type: 'string',
    default: '',
    secret: true,
  }),
  setting({
    key: 'LLM_MODEL',
    section: 'classifier',
    label: 'API model',
    description:
      'The model that classifies messages, as the API names it. With FreeLLMAPI, name one fast model, such as gpt-oss-120b, and add backups below: auto and auto:smart can pick one that takes over 40 seconds.',
    type: 'string',
    default: '',
  }),
  setting({
    key: 'LLM_BACKUP_MODELS',
    section: 'classifier',
    label: 'Backup API models',
    description:
      'Asked in this order when the API model gives no answer, for example because its free limit is used up. Separate them with commas. With FreeLLMAPI, end with auto, which covers every other model you have.',
    type: 'string',
    default: '',
  }),
  setting({
    key: 'LLM_TIMEOUT_MS',
    section: 'classifier',
    label: 'API time limit',
    description: 'How long to wait for an answer, shared by the API model and its backups. After this, the local model takes over if it is a backup.',
    type: 'int',
    default: '45000',
    min: 1,
  }),
  setting({
    key: 'LLM_FALLBACK',
    section: 'classifier',
    label: 'Use the local model as a backup',
    description:
      'Checks a message on your own machine when the API fails. Without it, that message goes through unchecked.',
    type: 'bool',
    default: '1',
  }),
  setting({
    key: 'OLLAMA_HOST',
    section: 'classifier',
    label: 'Ollama address',
    description:
      'Where the local model runs. The default suits the standard setup.',
    type: 'string',
    default: 'http://127.0.0.1:11434',
  }),
  setting({
    key: 'OLLAMA_MODEL',
    section: 'classifier',
    label: 'Local model',
    description:
      'The model that runs on your own machine.',
    type: 'string',
    default: 'llama3.2:3b',
  }),
  setting({
    key: 'RULE_PROPOSER_MODEL',
    section: 'classifier',
    label: 'Rule suggestion model',
    description:
      'The local model that writes a rule when you ask for one. Pick a larger one, such as a 7B: small models write poor rules. Leave blank to use the one that checks messages. An API uses its own model, and this one stands in when it fails.',
    type: 'string',
    default: '',
  }),
  setting({
    key: 'RULE_PROPOSER_TIMEOUT_MS',
    section: 'classifier',
    label: 'Suggestion time limit',
    description: 'How long to wait for a suggested rule before giving up.',
    type: 'int',
    default: '300000',
    min: 1,
  }),
  setting({
    key: 'CLASSIFIER_TIMEOUT_MS',
    section: 'classifier',
    label: 'Local time limit',
    description: 'How long to wait for the local model. After this, the message goes through unchecked.',
    type: 'int',
    default: '90000',
    min: 1,
  }),
  setting({
    key: 'CLASSIFIER_HISTORY_LIMIT',
    section: 'classifier',
    label: 'Earlier messages to read',
    description: 'How many messages from before are read along, to make sense of a new one.',
    type: 'int',
    default: '10',
    min: 0,
  }),
  setting({
    key: 'REMOVED_CONTEXT_WINDOW_MS',
    section: 'classifier',
    label: 'Removals count for',
    description: 'How long a removed message makes the next ones from that contact look more suspicious. After this, it is just an earlier message.',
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
    label: 'Let the AI write warnings',
    description: 'Experimental. Each warning says how many messages were removed and why, in the language of the contact. When off, a fixed text in their language is sent.',
    type: 'bool',
    default: '0',
  }),
  setting({
    key: 'WARNING_MODEL',
    section: 'warning',
    label: 'Warning model',
    description: 'The local model that writes warnings. Leave blank to use the one that checks messages. An API uses its own model, and this one stands in when it fails.',
    type: 'string',
    default: '',
  }),
  setting({
    key: 'WARNING_TIMEOUT_MS',
    section: 'warning',
    label: 'Writing time limit',
    description: 'How long the model may take for each step of a warning before the backup is sent.',
    type: 'int',
    default: '90000',
    min: 1,
  }),
  setting({ key: 'WARNING_TEMPERATURE', section: 'warning', label: 'Variety', description: '0 always words a warning the same way. Higher varies it more.', type: 'float', default: '0.4', min: 0 }),
  setting({
    key: 'WARNING_MAX_TOKENS',
    section: 'warning',
    label: 'Longest answer, in tokens',
    description: 'Stops a model that keeps repeating itself. A normal warning needs well under 100.',
    type: 'int',
    default: '150',
    min: 1,
  }),
  setting({
    key: 'WARNING_REPEAT_PENALTY',
    section: 'warning',
    label: 'Avoid repetition',
    description: '1 is off. Around 1.1 suits most models.',
    type: 'float',
    default: '1.1',
    min: 1,
  }),
  setting({
    key: 'WARNING_MAX_LENGTH',
    section: 'warning',
    label: 'Longest warning, in characters',
    description: 'A longer one is never cut short: the backup is sent instead.',
    type: 'int',
    default: '500',
    min: 1,
  }),
  setting({
    key: 'WARNING_MESSAGE',
    section: 'warning',
    label: 'Backup warning',
    description: 'Sent when a warning in the language of the contact can\'t be written.',
    type: 'string',
    default: "That message was removed for violating this chat's policy.",
    required: true,
  }),
  setting({ key: 'STRIKE_THRESHOLD', section: 'strikes', label: 'Strikes before a block', description: 'A contact usually gets one strike each time a message of theirs is removed.', type: 'int', default: '3', min: 1 }),
  setting({
    key: 'STRIKE_COOLDOWN_MS',
    section: 'strikes',
    label: 'Strike pause',
    description:
      'After a warning, more bad messages within this time are still removed, but add no strike and send no new warning. 0 turns it off.',
    type: 'int',
    default: String(5 * 60 * 1000),
    min: 0,
  }),
  setting({
    key: 'STRIKE_DECAY_MS',
    section: 'strikes',
    label: 'Strikes last',
    description:
      'A contact loses one strike each time this long passes without a new one. 0 keeps strikes forever.',
    type: 'int',
    default: String(24 * HOUR_MS),
    min: 0,
  }),
  setting({
    key: 'BLOCK_DURATION_MS',
    section: 'strikes',
    label: 'Block length',
    description: 'Blocks end by themselves. The exact time varies a little on purpose, so that it looks less automatic to WhatsApp.',
    type: 'int',
    default: String(24 * HOUR_MS),
    min: 1,
  }),
  setting({
    key: 'BLOCK_BACKOFF',
    section: 'strikes',
    label: 'Longer blocks each time',
    description:
      'Each new block of the same contact lasts longer than the one before.',
    type: 'bool',
    default: '0',
  }),
  setting({
    key: 'BLOCK_BACKOFF_BASE_MS',
    section: 'strikes',
    label: 'First block length',
    description: 'How long the first block lasts, give or take a little. The next ones are longer.',
    type: 'int',
    default: String(3 * HOUR_MS),
    min: 1,
  }),
  setting({
    key: 'BLOCK_BACKOFF_FACTOR',
    section: 'strikes',
    label: 'Each block is longer by',
    description: '2 means twice as long as the one before: 3, 6, 12, then 24 hours.',
    type: 'float',
    default: '2',
    min: 1,
  }),
  setting({
    key: 'BLOCK_BACKOFF_MAX_MS',
    section: 'strikes',
    label: 'Longest block',
    description: 'The most a block can last when blocks get longer each time. You can set another limit for a single contact.',
    type: 'int',
    default: String(7 * 24 * HOUR_MS),
    min: 1,
  }),
  setting({
    key: 'BLOCK_BACKOFF_RESET_MS',
    section: 'strikes',
    label: 'Start over after',
    description: 'A contact who goes this long without a block gets the first block length again.',
    type: 'int',
    default: String(7 * 24 * HOUR_MS),
    min: 1,
  }),
  setting({
    key: 'BLOCK_JITTER_MS',
    section: 'strikes',
    label: 'End varies by',
    description: 'Ends blocks up to this much earlier or later, so that it looks less automatic to WhatsApp. Never more than a quarter of the block when blocks get longer each time.',
    type: 'int',
    default: String(4 * HOUR_MS),
    min: 0,
  }),
  setting({
    key: 'UNBLOCK_POLL_INTERVAL_MS',
    section: 'strikes',
    label: 'Unblock check',
    description: 'How often the app checks whether a block has ended.',
    type: 'int',
    default: String(2 * 60 * 1000),
    min: 1,
  }),
  setting({
    key: 'BUFFER_WINDOW_MS',
    section: 'strikes',
    label: 'Wait for more',
    description: 'How long to wait after a message for the next one, so that several sent in a row are checked together.',
    type: 'int',
    default: '7000',
    min: 0,
  }),
  setting({
    key: 'NUISANCE_CALL_THRESHOLD',
    section: 'calls',
    label: 'Unanswered calls allowed',
    description: 'More calls than this without an answer count as a nuisance. You can set another limit for a single contact.',
    type: 'int',
    default: '2',
    min: 0,
  }),
  setting({
    key: 'UNANSWERED_CALL_DECAY_MS',
    section: 'calls',
    label: 'Forget a call after',
    description:
      'One unanswered call is forgotten each time this long passes without a new one, so somebody who calls once a day never reaches the limit. Answering clears them all. 0 never forgets.',
    type: 'int',
    default: String(24 * HOUR_MS),
    min: 0,
  }),
  setting({
    key: 'NUISANCE_CALL_STRIKE_THRESHOLD',
    section: 'calls',
    label: 'Call strikes before a block',
    description: 'Each nuisance call is one strike, counted separately from message strikes.',
    type: 'int',
    default: '3',
    min: 1,
  }),
  setting({
    key: 'NUISANCE_CALL_AUTO_REJECT',
    section: 'calls',
    label: 'Reject nuisance calls',
    description: 'Hang up on calls past that limit and warn the contact. When off, the phone keeps ringing and they are only warned.',
    type: 'bool',
    default: '1',
  }),
  setting({
    key: 'NUISANCE_CALL_WARNING_MESSAGE',
    section: 'calls',
    label: 'Backup call warning',
    description:
      'Sent when a warning in the language of the contact can\'t be written. {strikes} and {threshold} become their call strikes and the number that leads to a block.',
    type: 'string',
    default: 'Please stop calling repeatedly without a reply — this is strike {strikes} of {threshold}. Further calls may result in you being blocked.',
    required: true,
  }),
  setting({
    key: 'ALERT_NTFY_URL',
    section: 'general',
    label: 'Alerts through ntfy',
    description: 'The address of an ntfy topic, to be notified when WhatsApp stops being moderated and when it is back. It holds no message or contact details, but pick a topic name nobody could guess. Saving sends a test.',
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
