import { Ollama } from 'ollama';
import { configuredProvider, createProviderClient, ollamaLlmClient } from './llm-client.ts';
import type { LlmClient } from './llm-client.ts';
import { createOpenAiClient } from './openai-client.ts';

/**
 * The client the eval scripts measure: LLM_BASE_URL/LLM_API_KEY or
 * OLLAMA_HOST from the environment, otherwise the provider saved in the app.
 * Never has the local fallback, which would credit one model with another's
 * answers.
 */
export function createEvalClient(timeoutMs: number): LlmClient {
  const { LLM_BASE_URL, LLM_API_KEY, OLLAMA_HOST } = process.env;
  if (LLM_BASE_URL) return createOpenAiClient({ baseUrl: LLM_BASE_URL, apiKey: LLM_API_KEY ?? '', timeoutMs });
  if (OLLAMA_HOST) return ollamaLlmClient(new Ollama({ host: OLLAMA_HOST, fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(timeoutMs) }) }));
  return createProviderClient(configuredProvider(), timeoutMs);
}
