import type { Setting } from './types';

/** FreeLLMAPI's name for whichever of its models is free to answer. */
export const ANY_MODEL = 'auto';

/** The model names in a text, separated by commas, without blanks or repeats. */
export function parseModelNames(text: string): string[] {
  return [...new Set(text.split(',').map((name) => name.trim()).filter(Boolean))];
}

/** The API models in the order they are asked. */
export function modelChainOf(settings: Setting[]): string[] {
  const valueOf = (key: string) => settings.find((setting) => setting.key === key)?.value ?? '';
  return parseModelNames(`${valueOf('LLM_MODEL')},${valueOf('LLM_BACKUP_MODELS')}`);
}

/** Adds models at the end, but before a closing `auto`: nothing after it would ever get a turn. */
export function addModels(chain: string[], names: string[]): string[] {
  const added = names.filter((name) => !chain.includes(name));
  const endsWithAny = chain.at(-1) === ANY_MODEL;
  return endsWithAny ? [...chain.slice(0, -1), ...added, ANY_MODEL] : [...chain, ...added];
}

/** Moves one model by a number of places, or returns the same chain when it can't go there. */
export function moveModel(chain: string[], name: string, by: number): string[] {
  const from = chain.indexOf(name);
  const to = from + by;
  if (from === -1 || to < 0 || to >= chain.length) return chain;
  const rest = chain.filter((other) => other !== name);
  return [...rest.slice(0, to), name, ...rest.slice(to)];
}
