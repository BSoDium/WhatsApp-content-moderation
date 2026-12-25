import type { AuditLogEntry, ClassifierExchange, ModelSource } from '@/lib/types';

const ANSWER_SECONDS = 5.8;
const MS_PER_SECOND = 1000;

/** A made-up record of the model call behind a demo entry, shaped like the real one. */
export function demoTrace(entry: AuditLogEntry, policy: string, { backend, model, answeredBy }: ModelSource): ClassifierExchange[] {
  const { message, flagged, category, reason, error } = entry;
  return [
    {
      purpose: 'verdict',
      backend,
      request: {
        model,
        messages: [
          { role: 'system', content: `You are a content moderation filter for one specific person's personal WhatsApp chat.\n\n# Policy\n${policy}` },
          { role: 'user', content: `# Recent conversation\n(no prior context)\n\n# Newest message to classify\nContact: ${message}` },
        ],
        options: { temperature: 0 },
      },
      reply: error ? null : JSON.stringify({ target: flagged ? 'user' : 'no_one', category, reason, flagged }),
      reasoning: null,
      answeredBy: error ? null : answeredBy,
      error,
      durationMs: ANSWER_SECONDS * MS_PER_SECOND,
    },
  ];
}
