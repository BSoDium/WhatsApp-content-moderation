const STORAGE_KEY = 'own-model-chain';

/** Keeps a chain made by hand while a preset is tried out. Only on this device: it is a way back, not a setting. */
export function rememberOwnChain(models: string[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(models));
  } catch (err) {
    console.warn('Could not keep your own model list', err);
  }
}

export function readOwnChain(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter((name) => typeof name === 'string') : [];
  } catch (err) {
    console.warn('Could not read your own model list', err);
    return [];
  }
}
