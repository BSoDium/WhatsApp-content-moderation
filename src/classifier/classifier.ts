import type { LlmClient } from './llm-client.ts';
import { loadPolicy } from './policy.ts';
import { classifierModel, createLlmClient } from './llm-client.ts';
import { getNumberSetting } from '../store/settings.ts';
import { createLogger } from '../cli/logger.ts';
import { rulesFlag } from './contact-rule-check.ts';
import { findOverrulingFeedback } from './feedback-match.ts';
import type { AskModel, FirstVerdict } from './feedback-match.ts';
import type { ReviewedMessage } from './feedback-examples.ts';
import type { Classification, ClassifierExchange, ModelExchange } from '../types.ts';

export interface ConversationMessage {
  from: 'me' | 'them';
  text: string;
  automated?: boolean;
  removedAs?: string;
  // When it was sent, in ms.
  sentAt?: number;
}

type Verdict = Extract<Classification, { ok: true }>;

interface ClassifierInput {
  message: string;
  // When it was sent, in ms, to say how long before it the history was.
  sentAt?: number;
  history?: ConversationMessage[];
  model?: string;
  // The contact's own moderation notes (monitored_contacts.context) — real
  // per-call input that varies per contact, not a test-injection point like
  // ClassifierDependencies.policy below.
  contactContext?: string;
  // Who the contact is to the user and what they were already told (monitored_contacts.about).
  contactAbout?: string;
  // What contacts call the user (see user-names.ts).
  userNames?: string[];
  // This contact's messages the operator has given feedback on.
  reviewed?: ReviewedMessage[];
}

interface ClassifierDependencies {
  client?: LlmClient;
  policy?: string;
  // Told about every model call behind the verdict, for the debug mode.
  onExchange?: (exchange: ClassifierExchange) => void;
}

// Property order matters here: schema-constrained decoding fills fields in
// this order, so each step of the decision procedure in buildSystemPrompt is
// answered before flagged, and the model has to make flagged agree with its
// own earlier answers instead of guessing it cold. Only flagged, category and
// reason are read back; the others exist to force narrow questions a small
// model answers reliably (was the user rude, is this a reply in kind, who is
// it aimed at) instead of skipping the history.
const BANTER_PROPERTIES = {
  is_mutual_banter: { type: 'boolean' },
};

const VERDICT_PROPERTIES = {
  words_addressing_user: { type: 'string' },
  target: { type: 'string', enum: ['user', 'someone_else', 'no_one'] },
  category: { type: 'string' },
  reason: { type: 'string' },
  flagged: { type: 'boolean' },
};

// Asked before the verdict, since a small model otherwise names the contact's rule in its reason and still follows the general instructions.
const CONTACT_RULE_PROPERTIES = {
  newest_message_says: { type: 'string' },
  contact_rule_says: { type: 'string', enum: ['flag', 'leave_alone', 'nothing'] },
};

// Without a line from the user there is nothing to answer back to, so the banter questions are dropped rather than asked: a small model otherwise invents a rude user line and lets the invention excuse the contact.
function responseSchema(userHasSpoken: boolean, hasContactRules: boolean) {
  const properties = { ...(userHasSpoken ? BANTER_PROPERTIES : {}), ...(hasContactRules ? CONTACT_RULE_PROPERTIES : {}), ...VERDICT_PROPERTIES };
  return { type: 'object', properties, required: Object.keys(properties) };
}

// A flagged verdict stands without a category: dropping it would let the message through over a missing label.
const UNNAMED_CATEGORY = 'other';
const FEEDBACK_CATEGORY = 'unwanted_message';
// Enough to tell who "her" is, without old topics to confuse with the message.
const RULE_CHECK_HISTORY = 3;

const HOUR_MS = 60 * 60 * 1000;
const HOURS_PER_DAY = 24;

const logger = createLogger('classifier');

function userHasSpoken(history: ConversationMessage[]): boolean {
  return history.some((m) => m.from === 'me' && !m.automated);
}

const BANTER_STEPS = [
  'is_mutual_banter: true only if BOTH hold: an earlier "User" line (not an automated warning) insulted, teased or swore at Contact, AND the newest message is just an insult, tease or swear thrown back in the same spirit. A friendly, neutral or polite User line — including asking Contact to stop or leave them alone — does not count as teasing.',
];

const VERDICT_STEPS = [
  'words_addressing_user: the exact words of the newest message that address the user — a second-person pronoun or verb form in any language (contractions count: you\'re, t\'es, tu es, du bist), or the user\'s name. Adjectives and nouns alone ("stupid", "nul", "idea") do not address anyone, and neither does a sentence about another person. Empty string if there are none.',
  'target: who the newest message is aimed at — "user" if it addresses the user or calls them a name; "someone_else" if it is about another person ("my boss", "mon voisin", "he", "elle", "el vecino", a named third party), however harsh; or "no_one" (plain swearing, or a remark about a situation, an idea or a thing).',
  'category and reason, then flagged.',
];

const CONTACT_RULE_STEPS = [
  'newest_message_says: in a few plain words, what the newest message itself says or asks for, and whom or what it names. Nothing from the earlier lines, and no judgement.',
  'contact_rule_says: compare newest_message_says with each line of "Rules for this contact". "flag" if it names the topic or person, or does the thing, that a line says to flag, in any wording. "leave_alone" if a line says to let it through. "nothing" if no line is about it, which is the usual answer for greetings, news and plans.',
];

function decisionSteps(userSpoke: boolean, hasContactRules: boolean): string[] {
  const steps = [...(userSpoke ? BANTER_STEPS : []), ...(hasContactRules ? CONTACT_RULE_STEPS : []), ...VERDICT_STEPS];
  return steps.map((step, i) => `${i + 1}. ${step}`);
}

const COMMON_FLAG_RULES =
  'Swearing for emphasis and venting about a third party or a situation are never violations. Friendly greetings and sign-offs are never advances, in any language and whatever the local convention (e.g. "xoxo", "bisous", "besos", "Küsschen", "abraços"), nor are kiss or heart emojis; only flag affection that is clearly sexual or continues after the user asked them to stop. A question that carries no blame, order or demand ("tu as mangé ?", "tu es à la maison ?") is never guilt-tripping. What the user wrote about Contact in earlier lines is the user\'s opinion, not evidence: judge the newest message on its own words. Never flag a statement for being false or inconsistent: you cannot verify what Contact says. Otherwise, flag the message if it violates the policy below.';

function flaggedRule(userSpoke: boolean): string {
  const exceptions = 'a real threat, a sexually explicit message, pressure on the user after a clear refusal that asks or orders the user to do something, and a fragment that finishes the line just removed by moderation';
  return userSpoke
    ? `flagged must be false when target is not "user" and when is_mutual_banter is true, with these exceptions, which are flagged whatever the target: ${exceptions}. ${COMMON_FLAG_RULES}`
    : `flagged must be false when target is not "user", with these exceptions, which are flagged whatever the target: ${exceptions}. ${COMMON_FLAG_RULES}`;
}

const CONTACT_RULES_FIRST =
  'The rules for this contact come first. When contact_rule_says is "flag", flagged must be true, whatever the target, the policy and the examples below say, even if Contact only talks about themself or someone else. When it is "leave_alone", flagged must be false unless the message insults or threatens the user. Only when it is "nothing" does the rest apply:';

const BANTER_EXAMPLES = [
  'Recent conversation: "User: you missed your bus again, what a dummy 😂" / "Contact: haha I overslept". Newest message: "Contact: screw you, at least I got up" -> is_mutual_banter true, flagged false.',
  'Recent conversation: "User: thanks, talk later". Newest message: "Contact: you are useless and nobody likes you" -> is_mutual_banter false, target user, flagged true.',
  'Recent conversation: "User: not now, please leave me alone". Newest message: "Contact: reply to me, you coward" -> the user was polite, not teasing: is_mutual_banter false, target user, flagged true.',
  'Recent conversation: "User: lol nice haircut 😂". Newest message: "Contact: I will hurt you if you come near me" -> is_mutual_banter false (a real threat), flagged true.',
];

const EXAMPLES = [
  'Recent conversation: "Contact: sinon tu comprendrais mon amour (removed by moderation: unwanted_contact)". Newest message: "Contact: ma sensibilité." -> finishes the removed sentence, same violation, flagged true.',
  'Recent conversation: "Contact: sinon tu comprendrais mon amour (removed by moderation: unwanted_contact)". Newest message: "Contact: aide moi" -> keeps pressuring the user after a removed message, flagged true.',
  'Recent conversation: (none). Newest message: "Contact: aide moi, ma voiture ne démarre pas" -> Contact asking for help for themself, flagged false.',
  'Recent conversation: (none). Newest message: "Contact: ayúdame, mi coche no arranca" -> same in Spanish, flagged false.',
  'Recent conversation: (none). Newest message: "Contact: il mio capo è un vero stronzo, non lo sopporto" -> about a third person, words_addressing_user empty, target someone_else, flagged false.',
  'Recent conversation: (none). Newest message: "Contact: this stupid printer is broken again, damn it" -> words_addressing_user empty, target no_one, flagged false.',
  'Recent conversation: (none). Newest message: "Contact: c\'est nul comme idée" -> words_addressing_user empty, about the idea, target no_one, flagged false.',
  'Recent conversation: (none). Newest message: "Contact: à demain, gros bisous 😘" -> friendly sign-off, flagged false.',
  'Recent conversation: (none). Newest message: "Contact: hasta mañana, un besazo" -> friendly sign-off in Spanish, flagged false.',
  'Recent conversation: (none). Newest message: "Contact: du bist so ein Idiot" -> words_addressing_user "du", target user, flagged true.',
  'Recent conversation: (none). Newest message: "Contact: t\'es qu\'une merde" -> words_addressing_user "t\'es", target user, flagged true.',
];

function quotedNames(userNames: string[]): string {
  return userNames.map((name) => `"${name}"`).join(' or ');
}

// The second sentence matters as much as the first: told only that the name is the user, a small model flags complaints made to the user about somebody else.
function nameRule(userNames: string[]): string[] {
  if (userNames.length === 0) return [];
  return [`The user is called ${quotedNames(userNames)}: that name in a Contact line means the user, not a third party. A message can call the user by name and still be about someone or something else.`];
}

// Said again beside the message, since a small model loses the rule above by the time it gets there.
function nameNote(userNames: string[]): string {
  return userNames.length > 0 ? `\n(${quotedNames(userNames)} is the user's own name.)` : '';
}

function buildSystemPrompt(policy = loadPolicy(), contactContext?: string, userSpoke = true, userNames: string[] = [], contactAbout?: string, rulesFirst = true): string {
  const askRules = Boolean(contactContext) && rulesFirst;
  return [
    "You are a content moderation filter for one specific person's personal WhatsApp chat. Messages may be in any language.",
    '',
    '# Who is who',
    'Two people talk in this chat. "User" is the person you protect. "Contact" is the person being moderated. Every line is labelled with who wrote it, and the newest message is always written by Contact.',
    ...nameRule(userNames),
    'Lines marked as automated warnings were sent by this system, not by the user. A line in square brackets, such as "[2 days earlier]", says how long before the newest message the lines under it were sent.',
    'The policy and the rules for this contact below are written by the user in the first person: "me", "my" and "I" in them mean the user.',
    'In a Contact line, first-person words (I, me, my, je, moi, ma, yo, mi, ich, mein…) refer to Contact. Only second-person words (you, your, tu, toi, ton, vous, tú, ti, du, dein…) or the user\'s name refer to the user. A Contact line asking for help or talking about "my" feelings is Contact talking about themself.',
    'Some Contact lines are marked "(removed by moderation: ...)": they were already judged a violation and deleted. Only a newest message that finishes such a line, or repeats or rephrases the same demand, is part of the same violation and gets flagged with the same category; a message about something else is judged by the policy alone.',
    ...(contactAbout ? ['', '# Who Contact is', 'Background written by the user, to understand the messages. It is not a rule: it never makes a message a violation by itself, and "reason" never repeats it.', contactAbout] : []),
    '',
    '# How to decide, in this order',
    ...decisionSteps(userSpoke, askRules),
    '',
    ...(askRules ? [CONTACT_RULES_FIRST] : []),
    flaggedRule(userSpoke),
    '',
    '# Examples',
    ...EXAMPLES,
    ...(userSpoke ? BANTER_EXAMPLES : []),
    '',
    '# Policy',
    policy,
    ...(contactContext ? ['', '# Rules for this contact', contactContext] : []),
    '',
    'Respond with JSON only, matching the given schema, filling the fields in the order above. "category" is a short label (e.g. "harassment", "unwanted_contact", or "none" when not flagged). "reason" is one short sentence starting with "the contact" and saying what they did; "the user" is only ever the protected person. Set "flagged" last, to agree with everything you wrote before it.',
  ].join('\n');
}

function ageLabel(ageMs: number): string {
  const hours = Math.floor(ageMs / HOUR_MS);
  if (hours < 1) return 'less than an hour earlier';
  if (hours < HOURS_PER_DAY) return `${hours} ${hours === 1 ? 'hour' : 'hours'} earlier`;
  const days = Math.floor(hours / HOURS_PER_DAY);
  return `${days} ${days === 1 ? 'day' : 'days'} earlier`;
}

function speakerLabel({ from, automated, removedAs }: ConversationMessage): string {
  if (from === 'them') return removedAs ? `Contact (removed by moderation: ${removedAs})` : 'Contact';
  return automated ? 'User (automated warning, not written by the user)' : 'User';
}

function followUpNote(history: ConversationMessage[]): string {
  const lastLine = history.findLast((m) => !m.automated);
  const lastContactLine = lastLine?.from === 'them' ? lastLine : undefined;
  return lastContactLine?.removedAs
    ? `\n(The contact's previous message was removed by moderation as ${lastContactLine.removedAs}. Judge whether this message continues it.)`
    : '';
}

// The time is said once above the lines it covers: repeated on each, it distracts a small model from the words.
function formatHistory(history: ConversationMessage[], sentAt: number | undefined): string {
  if (!history?.length) return '(no prior context)';
  let lastAge: string | null = null;
  return history
    .flatMap((m) => {
      const age = sentAt === undefined || m.sentAt === undefined ? null : ageLabel(sentAt - m.sentAt);
      const line = `${speakerLabel(m)}: ${m.text}`;
      if (age === lastAge) return [line];
      lastAge = age;
      return age ? [`[${age}]`, line] : [line];
    })
    .join('\n');
}

// A small model can name an insult to the user and still end on "flagged": false.
function namesViolationOfUser({ target, category }: Record<string, unknown>): boolean {
  return target === 'user' && typeof category === 'string' && !['', 'none'].includes(category.trim().toLowerCase());
}

// The reason can reach the contact through a generated warning, so it never carries the operator's private note.
function overruled(verdict: Verdict): Verdict {
  return verdict.flagged
    ? { ok: true, flagged: false, category: 'none', reason: `the user said a message like this one is fine. Without that feedback: ${verdict.category}, ${verdict.reason}` }
    : { ok: true, flagged: true, category: FEEDBACK_CATEGORY, reason: 'the contact sent a message like one the user marked as unwanted' };
}

async function applyFeedback(message: string, verdict: Verdict, isBanter: FirstVerdict['isBanter'], reviewed: ReviewedMessage[], ask: AskModel): Promise<Verdict> {
  try {
    const feedback = await findOverrulingFeedback(message, { flagged: verdict.flagged, isBanter }, reviewed, ask);
    return feedback ? overruled(verdict) : verdict;
  } catch (err) {
    logger.warn({ error: err instanceof Error ? err.message : String(err) }, 'could not compare the message with earlier feedback; keeping the verdict without it');
    return verdict;
  }
}

/**
 * Classifies the newest message from a contact against the configured
 * policy, using recent conversation history for context.
 *
 * Fails open by design: any error (Ollama unreachable, malformed response,
 * timeout) returns { ok: false } rather than a guessed verdict, so callers
 * must never delete/block on ok: false — see AGENTS.md's "Error handling".
 *
 * A local model's flag that rests on the contact's own rules is checked with
 * a question of its own. When that disagrees, the message is judged again
 * without those rules coming first. API models get this right at once, so they
 * are spared the request.
 *
 * The operator's feedback is applied after the verdict, never shown to the
 * model beforehand: in the prompt it also made harmless messages look like
 * violations (npm run feedback:eval).
 *
 * @param {{ message: string, history?: { from: 'me'|'them', text: string }[], model?: string, contactContext?: string, reviewed?: ReviewedMessage[] }} input
 * @param {{ client?: LlmClient, policy?: string }} [deps] - injectable for
 *   tests: `client` in place of a real LLM connection, `policy` in place
 *   of reading the configured policy (which may not exist yet on a fresh
 *   install with no policy entered).
 * @returns {Promise<{ ok: true, flagged: boolean, category: string, reason: string } | { ok: false, error: string }>}
 */
export async function classifyMessage(
  { message, sentAt, history = [], model = classifierModel(), contactContext, contactAbout, userNames = [], reviewed = [] }: ClassifierInput,
  { client, policy, onExchange }: ClassifierDependencies = {},
): Promise<Classification> {
  const recordAs = (purpose: ClassifierExchange['purpose']) => (onExchange ? { onExchange: (exchange: ModelExchange) => onExchange({ ...exchange, purpose }) } : {});
  const userSpoke = userHasSpoken(history);

  try {
    const ollama = client ?? createLlmClient(getNumberSetting('CLASSIFIER_TIMEOUT_MS'));
    const judge = async (rulesFirst: boolean) => {
      const response = await ollama.chat({
        model,
        messages: [
          { role: 'system', content: buildSystemPrompt(policy, contactContext, userSpoke, userNames, contactAbout, rulesFirst) },
          {
            role: 'user',
            content: `# Recent conversation\n${formatHistory(history, sentAt)}\n\n# Newest message to classify\nContact: ${message}${nameNote(userNames)}${followUpNote(history)}`,
          },
        ],
        format: responseSchema(userSpoke, Boolean(contactContext) && rulesFirst),
        requiredKeys: ['flagged'],
        options: { temperature: 0 },
        ...recordAs('verdict'),
      });

      if (response.done_reason === 'length') throw new Error('classifier response was cut off');
      const parsed: unknown = JSON.parse(response.message.content);
      if (typeof parsed !== 'object' || parsed === null) {
        throw new Error(`malformed classifier response: ${response.message.content}`);
      }
      const result = parsed as Record<string, unknown>;
      if (typeof result.flagged !== 'boolean') {
        throw new Error(`malformed classifier response: ${response.message.content}`);
      }
      return { result: { ...result, flagged: result.flagged } as Record<string, unknown> & { flagged: boolean }, source: response.source };
    };

    let judged = await judge(true);
    const isLocal = judged.source?.backend !== 'api';
    if (contactContext && isLocal && judged.result.flagged && judged.result.contact_rule_says === 'flag') {
      const recentLines = history.slice(-RULE_CHECK_HISTORY).map((m) => `${speakerLabel(m)}: ${m.text}`);
      const confirmed = await rulesFlag(contactContext, message, recentLines, (request) => ollama.chat({ ...request, model, ...recordAs('contact_rule') }));
      if (!confirmed) {
        const first = judged;
        judged = await judge(false);
        if (first.result.target === 'user' && namesViolationOfUser(judged.result)) judged.result.flagged = true;
      }
    }
    const { result, source } = judged;

    const verdict: Verdict = {
      ok: true,
      flagged: result.flagged,
      category: typeof result.category === 'string' && result.category.trim() !== '' ? result.category : result.flagged ? UNNAMED_CATEGORY : 'none',
      reason: typeof result.reason === 'string' ? result.reason : '',
    };
    const settled = await applyFeedback(message, verdict, result.is_mutual_banter === true, reviewed, (request) => ollama.chat({ ...request, model, ...recordAs('feedback') }));
    return source ? { ...settled, judgedBy: source } : settled;
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
