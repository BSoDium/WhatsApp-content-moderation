import { useEffect, useState } from 'react';
import { builtFiles, watchForUpdate } from './appUpdate';

// Read before anything loads on demand and adds its own files to the page.
const RUNNING = builtFiles(document.documentElement.outerHTML);

/** Whether the server has a newer build of this app. Never in development, where Vite updates the page itself. */
export function useAppUpdate(): boolean {
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    if (!import.meta.env.PROD || RUNNING === '') return;
    return watchForUpdate(RUNNING, () => setAvailable(true));
  }, []);

  return available;
}
