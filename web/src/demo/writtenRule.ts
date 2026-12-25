import type { AuditLogEntry, WrittenRule } from '@/lib/types';
import { DEMO_PEOPLE, type PersonKind } from './people';

interface Topic {
  line: string;
  rationale: string;
}

const PRESSURE: Topic = {
  line: 'Flag a message when the contact pressures me to answer, call back or send money right away ("answer me", "réponds", "send it now").',
  rationale: 'Adds the pressure to answer that the messages you rated have in common.',
};
const SALES: Topic = {
  line: 'Flag a message when the contact pushes an offer I did not ask for ("last chance", "il ne reste que 3 places", "want to see how?").',
  rationale: 'Adds the sales pitches that arrive dressed up as a friendly invitation.',
};
const PRETEXTS: Topic = {
  line: 'Flag a message when the contact asks for a code, a card number, a small fee or gift cards, whatever the reason given.',
  rationale: 'Adds the pretexts used to get a code or a payment.',
};
const FALLBACK: Topic = {
  line: 'Leave alone venting about work, the weather or a broken machine, however harsh the words.',
  rationale: 'Keeps harsh words about things and work from being taken as aimed at you.',
};
const SEVERAL_RATIONALE = 'Adds what the messages you marked as missed have in common.';

const TOPICS: Partial<Record<PersonKind, Topic>> = { spammer: SALES, scammer: PRETEXTS };

function topicOf({ contactId }: AuditLogEntry): Topic {
  const kind = DEMO_PEOPLE.find(({ id }) => id === contactId)?.kind;
  return (kind && TOPICS[kind]) ?? PRESSURE;
}

/** Stands in for the model: one fixed line for each kind of message the rated ones show was missed. */
export function writeRule(currentRule: string, rated: AuditLogEntry[]): WrittenRule {
  const missed = rated.filter(({ feedback }) => feedback?.kind === 'false_negative');
  const topics = missed.length === 0 ? [FALLBACK] : [...new Set(missed.map(topicOf))];
  return {
    currentRule,
    candidate: [currentRule.trim(), ...topics.map(({ line }) => `- ${line}`)].join('\n').trim(),
    rationale: topics.length === 1 ? topics[0].rationale : SEVERAL_RATIONALE,
  };
}
