const WANTED_KEY = 'push-alerts-wanted';

/** Remembers the choice apart from the subscription, which a browser can drop by itself. Storage can be blocked; the choice is then forgotten. */
export function setPushWanted(wanted: boolean): void {
  try {
    if (wanted) localStorage.setItem(WANTED_KEY, '1');
    else localStorage.removeItem(WANTED_KEY);
  } catch (error: unknown) {
    console.warn('Could not remember the alerts setting', error);
  }
}

export function isPushWanted(): boolean {
  try {
    return localStorage.getItem(WANTED_KEY) === '1';
  } catch {
    return false;
  }
}
