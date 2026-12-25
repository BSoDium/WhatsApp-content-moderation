import type { ChatRequest as OllamaChatRequest, ChatResponse as OllamaChatResponse, Ollama } from 'ollama';
import { createOllamaClient } from './ollama-client.ts';
import { ollamaFormat } from './ollama-format.ts';
import { createOpenAiClient } from './openai-client.ts';
import { extractJsonReply } from './json-reply.ts';
import { createLogger } from '../cli/logger.ts';
import { getBoolSetting, getNumberSetting, getRawSetting } from '../store/settings.ts';
import type { ModelExchange } from '../types.ts';

export interface ChatRequest {
  model: string;
  messages: { role: 'system' | 'user' | 'assistant'; content: string }[];
  // A JSON schema constraining the reply, as Ollama's `format` takes it.
  format?: object;
  // The fields of `format` the caller can't do without; a reply lacking the others is still usable.
  requiredKeys?: readonly string[];
  options?: { temperature?: number; num_predict?: number; repeat_penalty?: number };
  // Told about every request this call really sends, retries and the fallback included.
  onExchange?: (exchange: ModelExchange) => void;
}

export interface ChatResponse {
  message: { content: string };
  // The model that answered, when the backend says.
  model?: string;
  // 'length' when the reply stopped at the token limit rather than by itself.
  done_reason?: string;
}

export interface InstalledModel {
  name: string;
  sizeBytes: number | null;
}

/**
 * The part of an LLM backend the classifier and warning generators use: one
 * chat call, plus listing the models a picker can offer. Ollama and any
 * OpenAI-compatible API sit behind it.
 */
export interface LlmClient {
  chat(request: ChatRequest): Promise<ChatResponse>;
  listModels(): Promise<InstalledModel[]>;
}

export type LlmProvider = 'ollama' | 'openai';

const logger = createLogger('llm-client');

export function configuredProvider(): LlmProvider {
  return getRawSetting('LLM_PROVIDER') === 'openai' ? 'openai' : 'ollama';
}

export function classifierModel(): string {
  return getRawSetting(configuredProvider() === 'openai' ? 'LLM_MODEL' : 'OLLAMA_MODEL');
}

/** One provider's client with no fallback, every request bounded by `timeoutMs`. */
export function createProviderClient(provider: LlmProvider, timeoutMs: number): LlmClient {
  if (provider === 'ollama') return ollamaLlmClient(createOllamaClient(timeoutMs));
  return createOpenAiClient({ baseUrl: getRawSetting('LLM_BASE_URL'), apiKey: getRawSetting('LLM_API_KEY'), timeoutMs });
}

/**
 * Builds the client for the configured LLM_PROVIDER. Settings are read on
 * every call, so an edit in the control app applies to the next
 * classification without a restart. With LLM_FALLBACK on, a failed API call
 * is answered by `fallbackModel` on the local Ollama. `timeoutMs` bounds
 * Ollama; the API has the shorter LLM_TIMEOUT_MS.
 */
export function createLlmClient(timeoutMs: number, fallbackModel = getRawSetting('OLLAMA_MODEL')): LlmClient {
  if (configuredProvider() === 'ollama') return createProviderClient('ollama', timeoutMs);
  const api = createProviderClient('openai', getNumberSetting('LLM_TIMEOUT_MS'));
  if (!getBoolSetting('LLM_FALLBACK')) return api;
  return withFallback(api, () => createProviderClient('ollama', timeoutMs), fallbackModel);
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

async function usableReply(client: LlmClient, request: ChatRequest): Promise<ChatResponse> {
  const reply = await client.chat(request);
  const { content } = reply.message;
  if (content.trim() === '') throw new Error('empty reply');
  if (request.format && reply.done_reason === 'length') throw new Error('reply was cut off');
  if (request.format && extractJsonReply(content, request) === null) throw new Error('reply does not match the requested JSON');
  return reply;
}

/**
 * Answers with `fallbackModel` whenever `primary` throws or replies with
 * something unusable. The fallback client is only built then, so a bad Ollama
 * host can't stop a working API.
 */
export function withFallback(primary: LlmClient, createFallback: () => LlmClient, fallbackModel: string): LlmClient {
  return {
    async chat(request) {
      try {
        return await usableReply(primary, request);
      } catch (err) {
        const error = errorMessage(err);
        logger.warn({ model: request.model, fallbackModel, error }, 'LLM API failed; asking the local model');
        try {
          return { ...(await createFallback().chat({ ...request, model: fallbackModel })), model: fallbackModel };
        } catch (fallbackErr) {
          throw new Error(`${error}; local fallback: ${errorMessage(fallbackErr)}`, { cause: fallbackErr });
        }
      }
    },
    listModels: () => primary.listModels(),
  };
}

async function ollamaChat(ollama: Ollama, request: OllamaChatRequest & { stream?: false }, onExchange: ChatRequest['onExchange']): Promise<OllamaChatResponse> {
  const startedAt = Date.now();
  const record = (outcome: Pick<ModelExchange, 'reply' | 'reasoning' | 'answeredBy' | 'error'>) =>
    onExchange?.({ backend: 'ollama', request, ...outcome, durationMs: Date.now() - startedAt });
  try {
    const response = await ollama.chat(request);
    record({ reply: response.message.content, reasoning: response.message.thinking || null, answeredBy: response.model ?? null, error: null });
    return response;
  } catch (err) {
    record({ reply: null, reasoning: null, answeredBy: null, error: errorMessage(err) });
    throw err;
  }
}

export function ollamaLlmClient(ollama: Ollama): LlmClient {
  return {
    chat: async ({ model, messages, format, options, requiredKeys, onExchange }) => {
      if (!format) return ollamaChat(ollama, { model, messages, options }, onExchange);
      const ordered = ollamaFormat(format);
      const reply = await ollamaChat(ollama, { model, messages, format: ordered.format, options }, onExchange);
      const json = extractJsonReply(reply.message.content, { format: ordered.format, requiredKeys: requiredKeys?.map(ordered.rename) });
      return json ? { ...reply, message: { content: ordered.restore(json) } } : reply;
    },
    listModels: async () => (await ollama.list()).models.map(({ name, size }) => ({ name, sizeBytes: size })),
  };
}
