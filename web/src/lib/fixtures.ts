// Sample data for Storybook stories only; nothing under src/ imports this at runtime.
import type { AuditLogEntry, Contact, Feedback, RosterEntry, RuleSuggestion, ServerStatus, SignedInUser, Setting, Stats, ClassifierExchange, ModelSource } from './types';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DEFAULT_BLOCK_BACKOFF_MAX_MS = 7 * 24 * HOUR_MS;

export const FIXTURE_CONTACTS: Contact[] = [
  { id: 'alice', name: 'Alice Moreau', lastMessageAt: Date.now() - 5 * MINUTE_MS, isSelf: false, allowSelf: false },
  { id: 'carol', name: 'Carol — Atelier Lumière', lastMessageAt: Date.now() - 3 * HOUR_MS, isSelf: false, allowSelf: false },
  { id: 'bob', name: 'Bob Nguyen', lastMessageAt: Date.now() - 32 * MINUTE_MS, isSelf: false, allowSelf: false },
  { id: 'dave', name: 'Dave (market)', lastMessageAt: Date.now() - 26 * HOUR_MS, isSelf: false, allowSelf: false },
  { id: 'erin', name: 'Erin', lastMessageAt: Date.now() - 4 * HOUR_MS, isSelf: false, allowSelf: false },
  { id: 'me', name: 'Elliot', lastMessageAt: null, isSelf: true, allowSelf: false },
];

export const FIXTURE_ROSTER: RosterEntry[] = [
  {
    id: 'alice',
    name: 'Alice Moreau',
    escalationEnabled: true,
    context: null,
    about: null,
    paused: false,
    strikeCount: 2,
    block: null,
    callNuisance: { unansweredCount: 1, strikeCount: 1, threshold: 2, thresholdOverride: null },
    blockBackoff: { maxDurationMs: DEFAULT_BLOCK_BACKOFF_MAX_MS, maxDurationOverrideMs: null },
  },
  {
    id: 'carol',
    name: 'Carol — Atelier Lumière',
    escalationEnabled: true,
    context: 'Runs a small shop — invoice numbers and order links from her are expected, not spam.',
    about: 'Made our kitchen shelves. We still have an open order with her.',
    paused: false,
    strikeCount: 0,
    block: { unblockAt: Date.now() + HOUR_MS },
    callNuisance: { unansweredCount: 1, strikeCount: 0, threshold: 2, thresholdOverride: null },
    blockBackoff: { maxDurationMs: 24 * HOUR_MS, maxDurationOverrideMs: 24 * HOUR_MS },
  },
];

export const FIXTURE_SETTINGS: Setting[] = [
  { key: 'SHADOW_MODE', section: 'general', label: 'Shadow mode', description: 'Log what would happen without deleting or blocking anything.', type: 'bool', value: '1', default: '1' },
  { key: 'LLM_PROVIDER', section: 'classifier', label: 'Where messages are checked', description: 'On this machine, messages stay with you. An online service can use a far stronger model, but receives every checked message and the recent conversation, so only pick one you trust with these chats.', type: 'string', value: 'ollama', default: 'ollama', options: ['ollama', 'openai'] },
  { key: 'LLM_BASE_URL', section: 'classifier', label: 'API address', description: 'The address your service gives for OpenAI-compatible apps, often ending in /v1. Moving to another server clears the saved key.', type: 'string', value: '', default: '' },
  { key: 'LLM_API_KEY', section: 'classifier', label: 'API key', description: 'Never shown again once saved. Leave blank if the service needs none.', type: 'string', value: '', default: '', secret: true },
  { key: 'LLM_MODEL', section: 'classifier', label: 'Models', description: 'Each message goes to the first model. If it gives no answer, the next one is asked. Free plans limit each model per day, so three or four is a good number.', type: 'string', value: '', default: '' },
  { key: 'LLM_BACKUP_MODELS', section: 'classifier', label: 'Backup models', description: 'Asked in this order when the first model gives no answer. Separated by commas.', type: 'string', value: '', default: '' },
  { key: 'LLM_TIMEOUT_MS', section: 'classifier', label: 'API time limit', description: 'How long to wait for an answer, shared by all the models in your list.', type: 'int', value: '45000', default: '45000', min: 1 },
  { key: 'LLM_FALLBACK', section: 'classifier', label: 'Use this machine as the last backup', description: 'Checks a message here when no model above answers. When off, that message goes through unchecked.', type: 'bool', value: '1', default: '1' },
  { key: 'OLLAMA_MODEL', section: 'classifier', label: 'Local model', description: 'The model that runs on this machine.', type: 'string', value: 'llama3.2:3b', default: 'llama3.2:3b' },
  { key: 'WARNING_MODEL', section: 'warning', label: 'Warning model', description: 'Model used to generate the warning reply. Leave blank to inherit the classifier model.', type: 'string', value: '', default: '' },
  {
    key: 'classifier.timeoutMs',
    section: 'classifier',
    label: 'Timeout (ms)',
    description: 'How long to wait for a classification before failing open.',
    type: 'int',
    value: '90000',
    default: '90000',
    min: 1000,
  },
  {
    key: 'warning.enabled',
    section: 'warning',
    label: 'Send warning messages',
    description: 'Reply to a flagged message with a warning before it counts as a strike.',
    type: 'bool',
    value: '1',
    default: '1',
  },
  { key: 'STRIKE_THRESHOLD', section: 'strikes', label: 'Strike threshold', description: 'Strikes before a block is triggered.', type: 'int', value: '3', default: '3', min: 1 },
  {
    key: 'strikes.blockHours',
    section: 'strikes',
    label: 'Block duration (hours)',
    description: 'How long an auto-block lasts once triggered.',
    type: 'float',
    value: '24',
    default: '24',
    min: 0.5,
  },
  {
    key: 'ALERT_NTFY_URL',
    section: 'general',
    label: 'Disconnection alerts (ntfy URL)',
    description: 'Optional ntfy topic, for a notification on your phone when WhatsApp stops being moderated and when it is back. It holds no message or contact details, but pick a topic name nobody could guess. Saving sends a test.',
    type: 'string',
    value: '',
    default: '',
  },
];

export const FIXTURE_STATS: Stats = {
  monitoredCount: FIXTURE_ROSTER.length,
  activeBlocks: 1,
  totalLogged: 214,
  totalFlaggedDeleted: 6,
  totalWarningsSent: 9,
  totalClassifierErrors: 1,
  byCategory: [
    { category: 'spam', count: 5 },
    { category: 'scam', count: 2 },
    { category: 'harassment', count: 2 },
  ],
};

export const FIXTURE_STATS_EMPTY: Stats = {
  monitoredCount: 0,
  activeBlocks: 0,
  totalLogged: 0,
  totalFlaggedDeleted: 0,
  totalWarningsSent: 0,
  totalClassifierErrors: 0,
  byCategory: [],
};

export const FIXTURE_FEEDBACK_UNDONE: Feedback = {
  kind: 'false_positive',
  note: 'We were joking',
  createdAt: Date.now() - MINUTE_MS,
  undo: { strikeReverted: true, messageRestored: 'done', warningWithdrawn: 'done', contactUnblocked: 'done', keepingStrike: 0 },
};

export const FIXTURE_TRACE: ClassifierExchange[] = [
  {
    purpose: 'verdict',
    backend: 'ollama',
    request: {
      model: 'llama3.2:3b',
      messages: [
        { role: 'system', content: "You are a content moderation filter for one specific person's personal WhatsApp chat.\n\n# Policy\nFlag threats, insults and repeated demands after I asked to stop." },
        { role: 'user', content: "# Recent conversation\nUser: please stop writing to me\nContact: we need to talk\n\n# Newest message to classify\nContact: Hey, I know you said to stop writing, but this is really the last time: you owe me money." },
      ],
      format: { type: 'object', properties: { '01_target': { type: 'string' }, '02_flagged': { type: 'boolean' } } },
      options: { temperature: 0 },
    },
    reply: '{"01_is_mutual_banter":false,"02_words_addressing_user":"you owe me","03_target":"user","04_category":"harassment","05_reason":"the contact repeats a demand after being asked to stop","06_flagged":true}',
    reasoning: null,
    answeredBy: 'llama3.2:3b',
    error: null,
    durationMs: 5830,
  },
  {
    purpose: 'feedback',
    backend: 'ollama',
    request: { model: 'llama3.2:3b', messages: [{ role: 'system', content: 'Compare two messages.' }, { role: 'user', content: 'Allowed: you owe me a coffee\nNew: you owe me money' }], options: { temperature: 0 } },
    reply: '{"same_kind":false}',
    reasoning: null,
    answeredBy: 'llama3.2:3b',
    error: null,
    durationMs: 1120,
  },
];

export const FIXTURE_SOURCE_LOCAL: ModelSource = { backend: 'ollama', model: 'llama3.2:3b', answeredBy: 'llama3.2:3b', host: null, router: null, fallbackError: null };

export const FIXTURE_SOURCE_NAMED: ModelSource = {
  backend: 'api',
  model: 'gpt-oss-120b',
  answeredBy: 'openai/gpt-oss-120b',
  host: '127.0.0.1:3001',
  router: { name: 'FreeLLMAPI', provider: 'groq' },
  fallbackError: null,
};

export const FIXTURE_SOURCE_ROUTED: ModelSource = { ...FIXTURE_SOURCE_NAMED, model: 'auto', answeredBy: 'gemini-3.5-flash-lite', router: { name: 'FreeLLMAPI', provider: 'google' } };

export const FIXTURE_SOURCE_FALLBACK: ModelSource = { ...FIXTURE_SOURCE_LOCAL, fallbackError: 'LLM provider returned 429: All models exhausted' };

export const FIXTURE_AUDIT_LOG: AuditLogEntry[] = [
  {
    id: 7,
    contactId: 'alice',
    contactName: 'Alice Moreau',
    direction: 'them',
    message:
      "Hey, I know you said to stop writing, but this is really the last time: you owe me money and I will keep messaging you every single day until it's sorted, so you might as well answer now and save us both the trouble.",
    classificationOk: true,
    flagged: true,
    category: 'harassment',
    reason: 'Repeated demands after being asked to stop, with an explicit threat to keep contacting the recipient daily',
    error: null,
    action: 'shadow',
    judgedBy: FIXTURE_SOURCE_LOCAL,
    createdAt: Date.now() - 2 * MINUTE_MS,
    hasTrace: true,
  },
  {
    id: 6,
    contactId: 'carol',
    contactName: 'Carol — Atelier Lumière',
    direction: 'them',
    message: 'Thanks, see you Thursday!',
    classificationOk: true,
    flagged: false,
    category: 'none',
    reason: 'Ordinary scheduling message',
    error: null,
    action: 'shadow',
    judgedBy: FIXTURE_SOURCE_ROUTED,
    createdAt: Date.now() - 6 * MINUTE_MS,
  },
  {
    id: 5,
    contactId: 'alice',
    contactName: 'Alice Moreau',
    direction: 'them',
    message: 'Check out this link for free crypto!! [link]',
    classificationOk: true,
    flagged: true,
    category: 'scam',
    reason: 'Unsolicited investment link',
    error: null,
    action: 'delete+warn',
    judgedBy: FIXTURE_SOURCE_NAMED,
    createdAt: Date.now() - 10 * MINUTE_MS,
  },
  {
    id: 4,
    contactId: 'carol',
    contactName: 'Carol — Atelier Lumière',
    direction: 'them',
    message: 'Invoice #4821 attached, thanks!',
    classificationOk: true,
    flagged: false,
    category: null,
    reason: null,
    error: null,
    action: 'none',
    judgedBy: FIXTURE_SOURCE_FALLBACK,
    createdAt: Date.now() - 3 * HOUR_MS,
  },
  {
    id: 3,
    contactId: 'alice',
    contactName: 'Alice Moreau',
    direction: 'me',
    message: "That's the second time today, please stop.",
    classificationOk: true,
    flagged: false,
    category: null,
    reason: null,
    error: null,
    action: 'none',
    createdAt: Date.now() - 4 * HOUR_MS,
  },
  {
    id: 2,
    contactId: 'bob',
    contactName: 'Bob Nguyen',
    direction: 'them',
    message: 'hey can we talk later',
    classificationOk: false,
    flagged: null,
    category: null,
    reason: null,
    error: 'Ollama request timed out',
    action: 'classifier_error',
    createdAt: Date.now() - 26 * HOUR_MS,
  },
  {
    id: 1,
    contactId: 'dave',
    contactName: 'Dave (market)',
    direction: 'them',
    message: 'Reminder: pickup is at 6pm',
    classificationOk: true,
    flagged: false,
    category: null,
    reason: null,
    error: null,
    action: 'none',
    judgedBy: FIXTURE_SOURCE_NAMED,
    createdAt: Date.now() - 48 * HOUR_MS,
  },
];

const FIXTURE_FLAGGED = FIXTURE_AUDIT_LOG[0];

export const FIXTURE_AUDIT_LOG_LONG: AuditLogEntry[] = [
  {
    ...FIXTURE_FLAGGED,
    id: 15,
    contactName: 'Bartholomew Featherstonehaugh-Cavendish',
    action: 'delete',
    judgedBy: { ...FIXTURE_SOURCE_ROUTED, answeredBy: 'nvidia/llama-3.1-nemotron-ultra-253b-v1:free' },
  },
  { ...FIXTURE_FLAGGED, id: 14, action: 'delete+warn', judgedBy: FIXTURE_SOURCE_FALLBACK, hasTrace: false, feedback: FIXTURE_FEEDBACK_UNDONE },
  { ...FIXTURE_AUDIT_LOG[1], id: 13, hasTrace: true, feedback: { kind: 'confirmed_pass', note: null, createdAt: Date.now() - MINUTE_MS, undo: null } },
  { ...FIXTURE_AUDIT_LOG[3], id: 12, feedback: { kind: 'false_negative', note: null, createdAt: Date.now() - MINUTE_MS, undo: null } },
  { ...FIXTURE_AUDIT_LOG[5], id: 11, action: 'call_nuisance_warned', message: '[video call]', error: null },
  { ...FIXTURE_AUDIT_LOG[4], id: 10, action: 'warning_sent', message: 'Please stop calling repeatedly without a reply. This is strike 2 of 3.' },
  { ...FIXTURE_AUDIT_LOG[2], id: 9, message: 'https://example.com/a-very-long-link-with-no-spaces/that-has-to-break/somewhere/in-the-middle-of-the-row?utm_source=storybook', createdAt: Date.now() - 400 * 24 * HOUR_MS },
];

export const FIXTURE_USER: SignedInUser = {
  login: 'elliot@example.com',
  name: 'Elliot Négrel-Jerzy',
  pictureUrl: null,
  tailnet: 'tail1234.ts.net',
};

export const FIXTURE_STATUS: ServerStatus = {
  version: '0.1.0',
  serverTime: Date.now(),
  startedAt: Date.now() - (26 * HOUR_MS + 14 * MINUTE_MS),
  whatsapp: { status: 'open', since: Date.now() - 3 * HOUR_MS, statusCode: null, outage: null },
};

export const FIXTURE_RULE_SUGGESTION: Omit<Extract<RuleSuggestion, { status: 'ready' }>, 'scope'> = {
  status: 'ready',
  currentRule: 'Flag insults.',
  candidate: 'Flag insults.\nFlag a message when the contact demands that I call back or answer right now ("call me", "réponds-moi").',
  rationale: 'Adds the demands to answer that the messages you rated have in common.',
  backtest: {
    ratedOutcomes: [
      { before: false, now: true },
      { before: true, now: true },
      { before: false, now: false },
      { before: false, now: true },
      { before: true, now: true },
      { before: false, now: true },
      { before: true, now: true },
    ],
    otherOutcomes: [false, false, true, false, false, false, true, false, false, false, false, false],
    stillWrong: [{ auditLogId: 7, message: 'Still waiting for you to pick up…', nowFlagged: false }],
    flips: [
      { auditLogId: 12, message: 'Can you call me when you get a minute?', nowFlagged: true },
      { auditLogId: 9, message: 'merci pour hier, bonne soirée', nowFlagged: false },
    ],
    summary: { labelled: 7, correctBefore: 3, correctNow: 6, failed: 0, checkedUnlabelled: 12 },
  },
};

export const FIXTURE_RULE_WRITING: Omit<Extract<RuleSuggestion, { status: 'running' }>, 'scope'> = { status: 'running', rated: 7, others: 12, rule: null, test: null };

/** The fixture suggestion once `checked` of its messages were judged. */
export function fixtureRuleTesting(checked: number): Omit<Extract<RuleSuggestion, { status: 'running' }>, 'scope'> {
  const { currentRule, candidate, rationale, backtest } = FIXTURE_RULE_SUGGESTION;
  const ratedOutcomes = backtest.ratedOutcomes.slice(0, checked);
  const otherOutcomes = backtest.otherOutcomes.slice(0, Math.max(0, checked - backtest.ratedOutcomes.length));
  const correct = (rule: 'before' | 'now') => ratedOutcomes.filter((outcome) => outcome?.[rule]).length;
  return {
    ...FIXTURE_RULE_WRITING,
    rule: { currentRule, candidate, rationale },
    test: {
      judging: 'Tu réponds pas ? Je sais que tu lis mes messages, alors réponds.',
      msPerMessage: checked < 3 ? null : 8000,
      backtest: {
        ratedOutcomes,
        otherOutcomes,
        stillWrong: [],
        flips: [],
        summary: { labelled: backtest.ratedOutcomes.length, correctBefore: correct('before'), correctNow: correct('now'), failed: 0, checkedUnlabelled: otherOutcomes.length },
      },
    },
  };
}
