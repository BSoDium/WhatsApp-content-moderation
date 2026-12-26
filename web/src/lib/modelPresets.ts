import { ANY_MODEL } from './modelChain';
import { newestOf, type FamilyName } from './modelGuide';

interface PresetRecipe {
  id: string;
  title: string;
  description: string;
  // The first ones the service offers make the list.
  families: FamilyName[];
  length: number;
}

export interface ModelPreset {
  id: string;
  title: string;
  description: string;
  models: string[];
}

export const RECOMMENDED_PRESET = 'balanced';

const RECIPES: PresetRecipe[] = [
  {
    id: RECOMMENDED_PRESET,
    title: 'Balanced',
    description: 'Good judgement and quick answers. Start here if you are not sure.',
    families: ['gptOss120', 'qwenMid', 'geminiFlashLite', 'gptLuna', 'claudeHaiku', 'mistralSmall', 'llama70'],
    length: 3,
  },
  {
    id: 'strongest',
    title: 'Strongest first',
    description: 'For subtle conversations. Often slower, and uses up a plan sooner.',
    families: ['claudeHaiku', 'gptLuna', 'geminiFlash', 'deepseekFlash', 'gptOss120', 'qwenMid'],
    length: 4,
  },
  {
    id: 'saver',
    title: 'Saves quota',
    description: 'Light models first, stronger ones as backup. Can miss subtle messages.',
    families: ['gptOss20', 'geminiFlashLite', 'mistralSmall', 'qwenMid', 'gptOss120', 'llama70'],
    length: 5,
  },
];
const MIN_KNOWN_MODELS = 2;

/** Ready-made chains out of what a service offers. One with a single known model, or the same as another, is no choice, so it is left out. */
export function presetsFrom(offered: string[]): ModelPreset[] {
  const presets: ModelPreset[] = [];
  for (const { families, length, ...about } of RECIPES) {
    const known = families.flatMap((family) => newestOf(family, offered) ?? []).slice(0, length);
    const models = offered.includes(ANY_MODEL) ? [...known, ANY_MODEL] : known;
    if (known.length >= MIN_KNOWN_MODELS && !presets.some((other) => isSameChain(other.models, models))) presets.push({ ...about, models });
  }
  return presets;
}

export function isSameChain(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((name, i) => name === b[i]);
}
