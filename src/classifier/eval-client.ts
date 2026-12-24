import { Ollama } from 'ollama';
import { classifierModel, configuredProvider, createProviderClient, ollamaLlmClient } from './llm-client.ts';
import type { LlmClient } from './llm-client.ts';
import { getRawSetting } from '../store/settings.ts';
import { createOpenAiClient } from './openai-client.ts';

interface EvalTarget {
  client: LlmClient;
  // The model to measure unless the caller names one.
  model: string;
}

/**
 * What the eval scripts measure: LLM_BASE_URL (with LLM_API_KEY) or
 * OLLAMA_HOST from the environment, otherwise the provider saved in the app.
 * Never has the local fallback, which would credit one model with another's
 * answers.
 */
export function createEvalTarget(timeoutMs: number): EvalTarget {
  const { LLM_BASE_URL, LLM_API_KEY, OLLAMA_HOST } = process.env;
  if (LLM_BASE_URL) {
    return { client: createOpenAiClient({ baseUrl: LLM_BASE_URL, apiKey: LLM_API_KEY ?? '', timeoutMs }), model: process.env.LLM_MODEL ?? getRawSetting('LLM_MODEL') };
  }
  if (LLM_API_KEY) throw new Error('LLM_API_KEY needs LLM_BASE_URL');
  if (OLLAMA_HOST) {
    const ollama = new Ollama({ host: OLLAMA_HOST, fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(timeoutMs) }) });
    return { client: ollamaLlmClient(ollama), model: process.env.OLLAMA_MODEL ?? getRawSetting('OLLAMA_MODEL') };
  }
  return { client: createProviderClient(configuredProvider(), timeoutMs), model: process.env.OLLAMA_MODEL ?? classifierModel() };
}
