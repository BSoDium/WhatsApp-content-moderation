import type { InstalledModel } from './useInstalledModels';
import type { Setting } from './types';

export type LlmProvider = 'ollama' | 'openai';

export const API_SETTINGS = ['LLM_BASE_URL', 'LLM_API_KEY', 'LLM_MODEL', 'LLM_FALLBACK'];

// Settings whose value is a model name; `inheritsClassifier` ones may be blank, meaning "use the classifier model".
export const MODEL_SETTINGS: Record<string, { inheritsClassifier: boolean }> = {
  LLM_MODEL: { inheritsClassifier: false },
  OLLAMA_MODEL: { inheritsClassifier: false },
  WARNING_MODEL: { inheritsClassifier: true },
};

// OLLAMA_MODEL stays an Ollama model whatever the provider, since it is also the API's local fallback.
export function modelSource(key: string, provider: LlmProvider): 'ollama' | 'api' {
  if (key === 'LLM_MODEL') return 'api';
  if (key === 'OLLAMA_MODEL') return 'ollama';
  return provider === 'openai' ? 'api' : 'ollama';
}

export function pullCommand(model: string): string {
  return `docker compose exec ollama ollama pull ${model}`;
}

export function isModelMissing(setting: Setting, installedModels: InstalledModel[] | null): boolean {
  return installedModels !== null && setting.key in MODEL_SETTINGS && setting.value !== '' && !installedModels.some((model) => model.name === setting.value);
}
