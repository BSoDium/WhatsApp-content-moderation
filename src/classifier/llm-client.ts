import type { ChatRequest as OllamaChatRequest, ChatResponse as OllamaChatResponse, Ollama } from 'ollama';
import { createOllamaClient } from './ollama-client.ts';
import { ollamaFormat } from './ollama-format.ts';
import { createOpenAiClient } from './openai-client.ts';
import { extractJsonReply } from './json-reply.ts';
import { asLive, createBackgroundClient } from './background-client.ts';
import { createSingleModelClient } from './single-model-client.ts';
import { createLogger } from '../cli/logger.ts';
import { getBoolSetting, getNumberSetting, getRawSetting } from '../store/settings.ts';
import type { ModelExchange, ModelSource } from '../types.ts';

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
  source?: ModelSource;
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

// About 15 requests a minute, half of what free API plans commonly allow.
const BACKGROUND_API_GAP_MS = 4000;

export function configuredProvider(): LlmProvider {
  return getRawSetting('LLM_PROVIDER') === 'openai' ? 'openai' : 'ollama';
}

export function classifierModel(): string {
  return getRawSetting(configuredProvider() === 'openai' ? 'LLM_MODEL' : 'OLLAMA_MODEL');
}

/** The host that messages are sent to when an API judges them, or null while everything stays on the local Ollama. */
export function apiHost(): string | null {
  if (configuredProvider() === 'ollama') return null;
  const baseUrl = getRawSetting('LLM_BASE_URL').trim();
  return URL.canParse(baseUrl) ? new URL(baseUrl).host : baseUrl;
}

/** One provider's client with no fallback, every request bounded by `timeoutMs` and ended early by `signal`. */
export function createProviderClient(provider: LlmProvider, timeoutMs: number, signal?: AbortSignal): LlmClient {
  if (provider === 'ollama') return ollamaLlmClient(createOllamaClient(timeoutMs, signal));
  return createOpenAiClient({ baseUrl: getRawSetting('LLM_BASE_URL'), apiKey: getRawSetting('LLM_API_KEY'), timeoutMs, signal });
}

interface ConfiguredClientOptions {
  timeoutMs: number;
  apiTimeoutMs?: number;
  fallbackModel?: string;
  signal?: AbortSignal;
}

function createConfiguredClient({ timeoutMs, apiTimeoutMs = getNumberSetting('LLM_TIMEOUT_MS'), fallbackModel = getRawSetting('OLLAMA_MODEL'), signal }: ConfiguredClientOptions): LlmClient {
  if (configuredProvider() === 'ollama') return createProviderClient('ollama', timeoutMs, signal);
  const api = createProviderClient('openai', apiTimeoutMs, signal);
  if (!getBoolSetting('LLM_FALLBACK')) return api;
  return withFallback(api, () => createProviderClient('ollama', timeoutMs, signal), fallbackModel);
}

/**
 * Builds the client for the configured LLM_PROVIDER. Settings are read on
 * every call, so an edit in the control app applies to the next
 * classification without a restart. With LLM_FALLBACK on, a failed API call
 * is answered by `fallbackModel` on the local Ollama. `timeoutMs` bounds
 * Ollama; the API has the shorter LLM_TIMEOUT_MS.
 */
export function createLlmClient(timeoutMs: number, fallbackModel?: string): LlmClient {
  return asLive(createConfiguredClient({ timeoutMs, fallbackModel }));
}

/** The configured client for work that must never hold up live moderation, until `cancelled`. */
export function createBackgroundLlmClient(options: Omit<ConfiguredClientOptions, 'signal'>, cancelled: AbortSignal): LlmClient {
  const gapMs = configuredProvider() === 'openai' ? BACKGROUND_API_GAP_MS : 0;
  const { chat } = createBackgroundClient((signal) => createConfiguredClient({ ...options, signal }), cancelled, { gapMs });
  return { chat, listModels: () => createConfiguredClient(options).listModels() };
}

/** Like createBackgroundLlmClient, with every reply from the model that gave the first one. */
export function createSingleModelLlmClient(timeoutMs: number, cancelled: AbortSignal): LlmClient {
  const first = createBackgroundLlmClient({ timeoutMs }, cancelled);
  const clientFor = (backend: ModelSource['backend']) =>
    backend === 'api'
      ? createBackgroundClient((signal) => createProviderClient('openai', getNumberSetting('LLM_TIMEOUT_MS'), signal), cancelled, { gapMs: BACKGROUND_API_GAP_MS })
      : createBackgroundClient((signal) => createProviderClient('ollama', timeoutMs, signal), cancelled);
  return { ...createSingleModelClient(first, clientFor, { cancelled }), listModels: first.listModels };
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
          const reply = await createFallback().chat({ ...request, model: fallbackModel });
          return { ...reply, model: fallbackModel, source: { ...ollamaSource(fallbackModel, reply.model), fallbackError: error } };
        } catch (fallbackErr) {
          throw new Error(`${error}; local fallback: ${errorMessage(fallbackErr)}`, { cause: fallbackErr });
        }
      }
    },
    listModels: () => primary.listModels(),
  };
}

function ollamaSource(model: string, answeredBy?: string): ModelSource {
  return { backend: 'ollama', model, answeredBy: answeredBy ?? null, host: null, router: null, fallbackError: null };
}

async function ollamaChat(ollama: Ollama, request: OllamaChatRequest & { stream?: false }, onExchange: ChatRequest['onExchange']): Promise<OllamaChatResponse & { source: ModelSource }> {
  const startedAt = Date.now();
  const record = (outcome: Pick<ModelExchange, 'reply' | 'reasoning' | 'answeredBy' | 'error'>) =>
    onExchange?.({ backend: 'ollama', request, ...outcome, durationMs: Date.now() - startedAt });
  try {
    const response = await ollama.chat(request);
    record({ reply: response.message.content, reasoning: response.message.thinking || null, answeredBy: response.model ?? null, error: null });
    return { ...response, source: ollamaSource(request.model, response.model) };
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
