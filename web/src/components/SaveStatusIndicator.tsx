import { Check, Loader2 } from 'lucide-react';
import type { SaveStatus } from '@/lib/useSettings';

export function SaveStatusIndicator({ status }: { status: SaveStatus }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {status === 'idle' && 'Changes are saved automatically.'}
      <span className="inline-flex items-center gap-1.5" aria-live="polite">
        {status === 'saving' && (
          <>
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            Saving
          </>
        )}
        {status === 'saved' && (
          <>
            <Check className="size-4" aria-hidden="true" />
            Saved
          </>
        )}
      </span>
    </span>
  );
}
