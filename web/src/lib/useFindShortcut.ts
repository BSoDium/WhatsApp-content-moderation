import { useEffect, type RefObject } from 'react';
import { isFindShortcut } from './findShortcut';

/** Sends the browser's "find in page" shortcut to a search field while that field can be used. Pressed again in the field, it opens the browser's own search. */
export function useFindShortcut(inputRef: RefObject<HTMLInputElement | null>, enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    function handleKeyDown(event: KeyboardEvent): void {
      const input = inputRef.current;
      if (event.defaultPrevented || !input || !isFindShortcut(event, navigator.platform)) return;
      // Another page or an open dialog hides the field, or makes it inert.
      const usable = input.offsetParent !== null && !input.closest('[inert], [aria-hidden="true"]');
      if (!usable || document.activeElement === input) return;
      event.preventDefault();
      input.focus();
      input.select();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [inputRef, enabled]);
}
