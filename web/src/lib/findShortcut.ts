type ShortcutEvent = Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'>;

/** Whether a key press is the browser's own "find in page": Command+F on Apple devices, where Control+F moves the caret, and Control+F elsewhere. */
export function isFindShortcut({ key, metaKey, ctrlKey, altKey, shiftKey }: ShortcutEvent, platform: string): boolean {
  if (key.toLowerCase() !== 'f' || altKey || shiftKey) return false;
  return /^(Mac|iP)/.test(platform) ? metaKey && !ctrlKey : ctrlKey && !metaKey;
}
