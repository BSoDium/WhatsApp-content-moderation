import { useEffect, useRef, useState } from 'react';

const COPIED_FEEDBACK_MS = 2000;

interface CopyToClipboard {
  // Browsers only expose the clipboard over HTTPS or on localhost, so it is missing at a plain LAN address.
  canCopy: boolean;
  copied: boolean;
  copy: () => Promise<void>;
}

export function useCopyToClipboard(text: string): CopyToClipboard {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      timer.current = setTimeout(() => setCopied(false), COPIED_FEEDBACK_MS);
    } catch (error) {
      console.warn('Could not copy to the clipboard', error);
      setCopied(false);
    }
  }

  return { canCopy: Boolean(navigator.clipboard), copied, copy };
}
