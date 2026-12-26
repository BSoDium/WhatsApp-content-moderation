import { useRef, useState } from 'react';

/**
 * The model chain as it is being edited: a change shows at once and is saved
 * in the background, one save at a time and the latest last, so that quick
 * taps can't overtake each other. A failed save brings the saved chain back.
 */
export function useModelChain(saved: string[], save: (models: string[]) => Promise<boolean>) {
  const [edited, setEdited] = useState<string[] | null>(null);
  const queued = useRef<string[] | null>(null);
  const saving = useRef(false);

  async function change(next: string[]): Promise<void> {
    setEdited(next);
    queued.current = next;
    if (saving.current) return;
    saving.current = true;
    while (queued.current) {
      const models: string[] = queued.current;
      queued.current = null;
      await save(models);
    }
    saving.current = false;
    setEdited(null);
  }

  return { models: edited ?? saved, change };
}
