import { formatCategory } from './activity';
import type { ClassifierExchange } from './types';

const MS_PER_SECOND = 1000;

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

const FIELD_NUMBER = /^\d+_/;

export interface AnswerField {
  name: string;
  value: string;
}

function readableValue(value: unknown): string {
  if (value === null || value === '') return 'None';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return typeof value === 'string' ? value : JSON.stringify(value);
}

/** The fields of a JSON reply in plain words, without the numbers that only set their order. Null for any other reply. */
export function answerFields(reply: string): AnswerField[] | null {
  try {
    const parsed: unknown = JSON.parse(reply);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
    return Object.entries(parsed).map(([key, value]) => ({ name: formatCategory(key.replace(FIELD_NUMBER, '')), value: readableValue(value) }));
  } catch {
    return null;
  }
}
