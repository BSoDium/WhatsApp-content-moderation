import { ArrowUp, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PillButton } from './PillButton';

export interface UpdateOffer {
  onUpdate: () => void;
  onDismiss: () => void;
}

/** What `SaveToast` holds for a new version. It offers the update instead of applying it: reloading by itself could take an unsaved edit with it. */
export function UpdateNotice({ onUpdate, onDismiss }: UpdateOffer) {
  return (
    <div className="flex min-w-0 items-center gap-2 pr-1.5 pl-2">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-blue-500 text-white" aria-hidden="true">
        <ArrowUp className="size-4" strokeWidth={2.5} />
      </span>
      <p className="truncate">Update available</p>
      <PillButton className="ml-1" onClick={onUpdate}>
        Update
      </PillButton>
      <Button type="button" variant="ghost" size="icon-sm" className="rounded-full text-foreground/70" aria-label="Not now" onClick={onDismiss}>
        <X />
      </Button>
    </div>
  );
}
