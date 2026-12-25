import type { ModelSource } from './types';

const LOCAL_NAME = 'Ollama';
const UNNAMED_API = 'API';

// 'openai/gpt-oss-120b:free' and 'gpt-oss-120b' are the same model to a reader.
function shortName(model: string): string {
  const name = model.slice(model.lastIndexOf('/') + 1);
  const tag = name.indexOf(':');
  return tag > 0 ? name.slice(0, tag) : name;
}

/** Whether another model answered than the one named in Settings, as with FreeLLMAPI's `auto`. A longer name for the same one, such as a dated version, doesn't count. */
export function isRouted({ model, answeredBy }: ModelSource): boolean {
  return answeredBy !== null && !shortName(answeredBy).toLowerCase().startsWith(shortName(model).toLowerCase());
}

function serviceName({ backend, router }: ModelSource): string {
  return backend === 'ollama' ? LOCAL_NAME : (router?.name ?? UNNAMED_API);
}

/** The few words on the row: only what Settings doesn't already tell. A model is named when a router picked it, otherwise just where it runs. */
export function sourceLabel(source: ModelSource): string {
  if (source.fallbackError !== null) return `${LOCAL_NAME} fallback`;
  if (source.backend === 'api' && isRouted(source)) return shortName(source.answeredBy ?? source.model);
  return serviceName(source);
}

export interface SourceDetails {
  model: string;
  facts: { label: string; value: string }[];
}

/** The whole story behind the label. */
export function sourceDetails(source: ModelSource): SourceDetails {
  const { backend, model, answeredBy, host, router } = source;
  const facts = [{ label: 'Service', value: serviceName(source) }];
  if (router?.provider) facts.push({ label: 'Provider', value: router.provider });
  if (backend === 'api' && !router && host) facts.push({ label: 'Address', value: host });
  if (isRouted(source)) facts.push({ label: 'Asked for', value: model });
  return { model: answeredBy ?? model, facts };
}
