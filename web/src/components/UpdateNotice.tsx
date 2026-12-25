import { ArrowUp } from 'lucide-react';
import { Notice } from './Notice';
import { PillButton } from './PillButton';

/** Offers the update instead of applying it: reloading by itself could take an unsaved edit with it. */
export function UpdateNotice({ onUpdate }: { onUpdate: () => void }) {
  return (
    <Notice tone="info" icon={ArrowUp} title="Update available" action={<PillButton onClick={onUpdate}>Update</PillButton>} className="sm:w-fit sm:gap-x-4">
      A new version of Curtain is ready.
    </Notice>
  );
}
