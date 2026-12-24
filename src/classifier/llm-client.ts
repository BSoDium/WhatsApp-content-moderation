import type { Ollama } from 'ollama';
import { createOllamaClient } from './ollama-client.ts';
import { createOpenAiClient } from './openai-client.ts';
import { extractJsonReply } from './json-reply.ts';
import { createLogger } from '../cli/logger.ts';
import { getBoolSetting, getRawSetting } from '../store/settings.ts';

export interface ChatRequest {
  model: string;
  messages: { role: 'system' | 'user' | 'assistant'; content: string }[];
  // A JSON schema constraining the reply, as Ollama's `format` takes it.
  format?: object;
  options?: { temperature?: number; num_predict?: number; repeat_penalty?: number };
}

export interface ChatResponse {
  message: { content: string };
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
 * is answered by the local Ollama model, with a timeout of its own.
 */
export function createLlmClient(timeoutMs: number): LlmClient {
  const provider = configuredProvider();
  const client = createProviderClient(provider, timeoutMs);
  if (provider === 'ollama' || !getBoolSetting('LLM_FALLBACK')) return client;
  return withFallback(client, createProviderClient('ollama', timeoutMs), getRawSetting('OLLAMA_MODEL'));
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

async function usableReply(client: LlmClient, request: ChatRequest): Promise<ChatResponse> {
  const reply = await client.chat(request);
  const { content } = reply.message;
  if (content.trim() === '') throw new Error('empty reply');
  if (request.format && extractJsonReply(content, request.format) === null) throw new Error('reply does not match the requested JSON');
  return reply;
}

/** Answers with `fallback` and `fallbackModel` whenever `primary` throws or replies with something unusable. */
export function withFallback(primary: LlmClient, fallback: LlmClient, fallbackModel: string): LlmClient {
  return {
    async chat(request) {
      try {
        return await usableReply(primary, request);
      } catch (err) {
        const error = errorMessage(err);
        logger.warn({ model: request.model, fallbackModel, error }, 'LLM API failed; asking the local model');
        try {
          return await fallback.chat({ ...request, model: fallbackModel });
        } catch (fallbackErr) {
          throw new Error(`${error}; local fallback: ${errorMessage(fallbackErr)}`, { cause: fallbackErr });
        }
      }
    },
    listModels: () => primary.listModels(),
  };
}

export function ollamaLlmClient(ollama: Ollama): LlmClient {
  return {
    chat: (request) => ollama.chat(request),
    listModels: async () => (await ollama.list()).models.map(({ name, size }) => ({ name, sizeBytes: size })),
  };
}
