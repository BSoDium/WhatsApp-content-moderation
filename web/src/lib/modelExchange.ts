import type { ClassifierExchange } from './types';

const MS_PER_SECOND = 1000;

/** Indents JSON for reading. Anything else comes back exactly as the model wrote it. */
export function readableReply(reply: string): string {
  try {
    const parsed: unknown = JSON.parse(reply);
    return typeof parsed === 'object' && parsed !== null ? JSON.stringify(parsed, null, 2) : reply;
  } catch {
    return reply;
  }
}

/** Splits a request into its messages and everything else that was sent with them. */
export function splitRequest({ messages, model, ...settings }: ClassifierExchange['request']) {
  return {
    model,
    settings,
    instructions: messages.filter(({ role }) => role === 'system').map(({ content }) => content).join('\n\n'),
    conversation: messages.filter(({ role }) => role !== 'system').map(({ content }) => content).join('\n\n'),
  };
}

/** Which model replied, how it was reached and how long it took. */
export function exchangeSummary({ backend, request, answeredBy, durationMs }: ClassifierExchange): string {
  const model = answeredBy && answeredBy !== request.model ? `${request.model} (answered by ${answeredBy})` : request.model;
  return [model, backend === 'ollama' ? 'Ollama' : 'API', `${(durationMs / MS_PER_SECOND).toFixed(1)} s`].join(' · ');
}
