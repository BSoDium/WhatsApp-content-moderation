interface ModelFamily {
  // Tested against a name without its maker, version tag and capitals. Its first group is the version, when it has several.
  pattern: RegExp;
  note: string;
}

// Only `gpt-oss-120b` was measured on this app's own test messages (docs/decisions.md). The other notes say what a model is, not how well it moderates.
const FAMILIES = {
  gptOss120: { pattern: /^(?:openai-)?gpt-oss-120b$/, note: 'Right on 50 of 53 tricky messages' },
  gptOss20: { pattern: /^(?:openai-)?gpt-oss-20b$/, note: 'Small and light' },
  qwenMid: { pattern: /^qwen-?(\d(?:[.-]\d)?)-(?:27b|32b|35b-a3b)$/, note: 'Mid-size, a good second' },
  geminiFlash: { pattern: /^gemini-(\d(?:\.\d)?)-flash$/, note: 'Strong, but free plans allow few messages' },
  geminiFlashLite: { pattern: /^gemini-(\d(?:\.\d)?)-flash-lite$/, note: 'Small and light' },
  deepseekFlash: { pattern: /^deepseek-v(\d(?:\.\d)?)-flash(?:-\d+)?$/, note: 'Strong' },
  claudeHaiku: { pattern: /^claude-haiku-(\d(?:[.-]\d)?)$/, note: 'Strong, usually paid' },
  gptLuna: { pattern: /^gpt-(\d(?:\.\d)?)-luna$/, note: 'Strong, usually paid' },
  mistralSmall: { pattern: /^mistral-small-(\d|latest)$/, note: 'Small and light' },
  llama70: { pattern: /^llama-(\d\.\d)-70b(?:-(?:instruct|versatile))?$/, note: 'Older, fine as a backup' },
} satisfies Record<string, ModelFamily>;

export type FamilyName = keyof typeof FAMILIES;

const UNSUITED = /(?:^|[-_.])(?:tts|stt|asr|whisper|speech|voice|audio|live|embed(?:ding)?s?|rerank(?:er)?|ocr|image|video|diffusion|guard|orpheus|moondream\d?)(?=$|[-_.])/;
const FREE_TAG = /:free$/;
const PARAMETERS_IN_BILLIONS = /(?:^|-)(\d+(?:\.\d+)?)b(?=$|-)/;
const VERY_SMALL_BILLIONS = 9;

function plainName(name: string): string {
  return name.toLowerCase().replace(FREE_TAG, '').split('/').at(-1) ?? '';
}

/** Whether a model does something else than answer in text, such as speaking or drawing, going by its name. */
export function isUnsuited(name: string): boolean {
  return UNSUITED.test(plainName(name));
}

function familyOf(plain: string): ModelFamily | undefined {
  return Object.values(FAMILIES).find(({ pattern }) => pattern.test(plain));
}

export function isKnown(name: string): boolean {
  return familyOf(plainName(name)) !== undefined;
}

/** What to know about a model before choosing it, or nothing for one the app doesn't know. */
export function noteOn(name: string): string | undefined {
  const plain = plainName(name);
  if (isUnsuited(name)) return 'Not made for judging messages';
  const known = familyOf(plain);
  if (known) return known.note;
  const billions = PARAMETERS_IN_BILLIONS.exec(plain)?.[1];
  return billions !== undefined && Number(billions) <= VERY_SMALL_BILLIONS ? 'Very small, likely to miss subtle messages' : undefined;
}

function versionOf(name: string, { pattern }: ModelFamily): number {
  const version = Number(pattern.exec(plainName(name))?.[1]?.replace('-', '.'));
  return Number.isNaN(version) ? 0 : version;
}

/** The newest offered model of a family. A free one goes before the same one paid, so that a preset doesn't start a bill where it needn't. */
export function newestOf(family: FamilyName, offered: string[]): string | undefined {
  const definition: ModelFamily = FAMILIES[family];
  return offered
    .filter((name) => definition.pattern.test(plainName(name)))
    .sort((a, b) => versionOf(b, definition) - versionOf(a, definition) || Number(FREE_TAG.test(b)) - Number(FREE_TAG.test(a)) || a.length - b.length)
    .at(0);
}
