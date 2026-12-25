import { subscribeControlEvents } from './controlEvents';

const BUILT_FILE = /(?:src|href)="(\/assets\/[^"]+)"/g;

/** The built files a page names. Their names hold a hash of their contents, so another list means another build. */
export function builtFiles(html: string): string {
  return [...html.matchAll(BUILT_FILE)].map(([, path]) => path).sort().join('\n');
}

/**
 * Calls back once the server offers another build of the app than `running`.
 * It looks whenever the live connection opens, which it does again after the
 * server restarts for an update, and whenever the app comes back to the front.
 * A server update that leaves the app itself unchanged is not reported.
 */
export function watchForUpdate(running: string, onUpdate: () => void): () => void {
  let stopped = false;

  async function check(): Promise<void> {
    try {
      const response = await fetch('/', { cache: 'no-store' });
      if (!response.ok) return;
      const offered = builtFiles(await response.text());
      // A page without built files is not this app: a proxy's sign-in page, say.
      if (!stopped && offered !== '' && offered !== running) onUpdate();
    } catch (error: unknown) {
      console.warn('Could not look for an update', error);
    }
  }

  function handleVisibility(): void {
    if (document.visibilityState === 'visible') void check();
  }

  const unsubscribe = subscribeControlEvents({
    onTopic: () => {},
    onLiveChange: (live) => {
      if (live) void check();
    },
  });
  document.addEventListener('visibilitychange', handleVisibility);
  return () => {
    stopped = true;
    unsubscribe();
    document.removeEventListener('visibilitychange', handleVisibility);
  };
}
