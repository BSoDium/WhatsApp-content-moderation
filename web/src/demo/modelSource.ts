import type { ModelSource } from '@/lib/types';

const ROUTED_MODELS = ['gpt-oss-120b', 'gemini-3.5-flash-lite', 'llama-3.3-70b-versatile'];

/** The model a demo message is judged by under the current settings. An `auto` model rotates, as a router would. */
export function demoModelSource(settingValue: (key: string) => string, entryId: number): ModelSource {
  if (settingValue('LLM_PROVIDER') !== 'openai') {
    const model = settingValue('OLLAMA_MODEL');
    return { backend: 'ollama', model, answeredBy: model, host: null, router: null, fallbackError: null };
  }
  const model = settingValue('LLM_MODEL');
  const baseUrl = settingValue('LLM_BASE_URL');
  const routed = model.startsWith('auto');
  return {
    backend: 'api',
    model,
    answeredBy: routed ? ROUTED_MODELS[entryId % ROUTED_MODELS.length] : model,
    host: URL.canParse(baseUrl) ? new URL(baseUrl).host : null,
    router: routed ? { name: 'FreeLLMAPI', provider: null } : null,
    fallbackError: null,
  };
}
