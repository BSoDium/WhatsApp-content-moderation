import { classifierModel, configuredProvider, createLlmClient } from './llm-client.ts';
import type { LlmClient } from './llm-client.ts';
import { withoutReasoning } from './json-reply.ts';
import { getNumberSetting, getRawSetting } from '../store/settings.ts';

// WARNING_MODEL names an Ollama model; empty (its manifest default) means "same as the classifier", so `||` not `??`.
function localWarningModel(): string {
  return getRawSetting('WARNING_MODEL') || getRawSetting('OLLAMA_MODEL');
}

// An API writes warnings with its one model: a name picked for Ollama means nothing to it.
export function warningModel(): string {
  return configuredProvider() === 'openai' ? classifierModel() : localWarningModel();
}

export function createWarningClient(): LlmClient {
  return createLlmClient(getNumberSetting('WARNING_TIMEOUT_MS'), localWarningModel());
}

// num_predict and repeat_penalty bound a degenerate loop: at CPU decode speeds an unbounded one runs until the request timeout.
export function generationOptions() {
  return {
    temperature: getNumberSetting('WARNING_TEMPERATURE'),
    num_predict: getNumberSetting('WARNING_MAX_TOKENS'),
    repeat_penalty: getNumberSetting('WARNING_REPEAT_PENALTY'),
  };
}

// Collapses the formatting a small local model adds (quotes, stray newlines, emoji) into the single plain line a text message would be.
function sanitizeWarning(raw: string): string {
  const collapsed = raw.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '').replace(/\s+/g, ' ').trim();
  return collapsed.replace(/^["'“‘`]+/, '').replace(/(?<!["'”’`])["'”’`]+$/, '').trim();
}

const REFUSAL_PATTERN = /^(i can(?:no|['’])t|i cannot|i(?:['’]m| am) (?:sorry|unable|not able|not going)|i won['’]?t|sorry\b|je ne peux pas|je ne vais pas|je suis désolé|désolé)/i;

// A model that balks at the flagged text answers with a refusal, which is non-empty and would otherwise be sent to the contact as the warning.
function looksLikeRefusal(text: string): boolean {
  return REFUSAL_PATTERN.test(text);
}

// What a model's reasoning or chat template leaves behind when it isn't in a form withoutReasoning knows.
const LEFTOVER_MARKUP = /<\/?[a-z_][^<>]*>|<[|｜]|\|>|\[\/?THINK\]|◁/i;

type WarningFailure = 'markup' | 'empty' | 'refused' | 'too_long';

// `cutOff` is Ollama's done_reason 'length': the reply stopped at WARNING_MAX_TOKENS, not at the end of a sentence.
export type GeneratedText = string | { text: string; cutOff: boolean };
type CheckedWarning = { ok: true; text: string } | { ok: false; error: string; failure: WarningFailure };
type GeneratedWarning = { ok: true; text: string } | { ok: false; error: string };

const MAX_ATTEMPTS = 2;
const RETRY_LENGTH_FRACTION = 0.6;

/**
 * Cleans a generated warning and decides whether it is fit to send whole.
 * Never truncates: a warning cut mid-sentence reads worse than the static
 * fallback, so empty, refused and over-long output all fail.
 */
function checkWarning(generated: GeneratedText, maxLength: number): CheckedWarning {
  const { text: raw, cutOff } = typeof generated === 'string' ? { text: generated, cutOff: false } : generated;
  const text = sanitizeWarning(raw);
  if (cutOff) return { ok: false, error: `warning message cut off at the token limit: ${text}`, failure: 'too_long' };
  if (!text) return { ok: false, error: 'empty warning message generated', failure: 'empty' };
  if (LEFTOVER_MARKUP.test(text)) return { ok: false, error: `model markup in the warning: ${text}`, failure: 'markup' };
  if (looksLikeRefusal(text)) return { ok: false, error: `model refused to write the warning: ${text}`, failure: 'refused' };
  if (text.length > maxLength) {
    return { ok: false, error: `warning message too long (${text.length} > ${maxLength}): ${text}`, failure: 'too_long' };
  }
  return { ok: true, text };
}

const DEFAULT_RETRY_KEEP = 'Drop the mention of the removed message; say only that this is an automated system and the consequence.';

function retryHint(failure: WarningFailure, maxLength: number, keep: string): string | null {
  if (failure !== 'too_long') return null;
  const target = Math.max(Math.floor(maxLength * RETRY_LENGTH_FRACTION), 1);
  return `Your previous reply was too long. Write it again as ONE sentence of at most ${target} characters. ${keep}`;
}

/**
 * Runs `generate` until it yields a warning fit to send whole, up to
 * MAX_ATTEMPTS times, telling the model to be shorter after an over-long
 * attempt. Returns { ok: false } once attempts run out so the caller falls
 * back to the static message.
 *
 * `generate` may throw (Ollama unreachable, timeout); that propagates
 * without a retry, since repeating a timed-out call would only double the
 * wait before the fallback.
 */
export async function generateChecked(
  generate: (retryHint: string | null) => Promise<GeneratedText>,
  maxLength: number,
  retryKeep = DEFAULT_RETRY_KEEP,
): Promise<GeneratedWarning> {
  let hint: string | null = null;
  let lastError = '';

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const checked = checkWarning(await generate(hint), maxLength);
    if (checked.ok) return checked;
    lastError = checked.error;
    hint = retryHint(checked.failure, maxLength, retryKeep);
  }

  return { ok: false, error: lastError };
}

export function generatedText(response: { message: { content: string }; done_reason?: string }): GeneratedText {
  return { text: withoutReasoning(response.message.content), cutOff: response.done_reason === 'length' };
}
