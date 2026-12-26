import { useEffect, useRef, useState } from 'react';
import type { SaveResult } from './saveFeedback';
import { useSaveButton } from './useSaveButton';

/** The unsaved text of one field with its own Save button. A live update replaces the text only while it has no edits. */
export function useTextDraft(saved: string, onSave: (text: string) => Promise<SaveResult<void>>) {
  const [text, setText] = useState(saved);
  const button = useSaveButton();
  const lastSynced = useRef(saved);
  // The server stores the trimmed value.
  const dirty = text.trim() !== saved;

  useEffect(() => {
    setText((current) => (current.trim() === lastSynced.current ? saved : current));
    lastSynced.current = saved;
  }, [saved]);

  return {
    text,
    dirty,
    state: button.state,
    failure: button.reason,
    edit(next: string) {
      setText(next);
      if (button.state === 'error') button.reset();
    },
    replace(next: string) {
      button.reset();
      setText(next);
    },
    save: () => button.run(() => onSave(text)),
    discard() {
      button.reset();
      setText(saved);
    },
  };
}

export type TextDraft = ReturnType<typeof useTextDraft>;
