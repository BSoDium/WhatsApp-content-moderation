import { getRawSetting } from '../store/settings.ts';

const MAX_NAMES = 5;
const MAX_NAME_LENGTH = 60;
const HAS_LETTER = /\p{L}/u;

// Quotes and line breaks would let a name end its own sentence in the prompt.
function cleanName(name: string): string {
  return name.replace(/["“”\s]+/g, ' ').trim().slice(0, MAX_NAME_LENGTH).trim();
}

/**
 * What contacts call the user, for the classifier to tell them from a third
 * party: the USER_NAMES setting, or the WhatsApp profile name while that is
 * blank. A profile name without a letter, such as the `~` a new link starts
 * with, says nothing and is left out.
 */
export function resolveUserNames(profileName?: string | null): string[] {
  const saved = getRawSetting('USER_NAMES').split(',');
  const names = saved.some((name) => name.trim()) ? saved : [profileName ?? ''];
  return [...new Set(names.map(cleanName).filter((name) => HAS_LETTER.test(name)))].slice(0, MAX_NAMES);
}
