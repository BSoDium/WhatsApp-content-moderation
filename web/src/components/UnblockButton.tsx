import { useState } from 'react';
import { LockOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { blockedLabel } from '@/lib/blockEnd';

// Shared with the row's other action, so that they read as a pair.
export const ROW_ACTION = 'shrink-0 rounded-full bg-background px-3 hover:bg-background/60 dark:bg-secondary dark:hover:bg-secondary/70';

interface UnblockButtonProps {
  blockedUntil: number | null;
  contactName: string;
  onUnblock: () => Promise<void>;
}

export function UnblockButton({ blockedUntil, contactName, onUnblock }: UnblockButtonProps) {
  const [pending, setPending] = useState(false);
  const status = blockedLabel(blockedUntil);

  async function handleClick(event: React.MouseEvent<HTMLButtonElement>): Promise<void> {
    event.stopPropagation();
    setPending(true);
    try {
      await onUnblock();
    } finally {
      setPending(false);
    }
  }

  return (
    <Button
      variant="secondary"
      size="sm"
      aria-label={`Unblock ${contactName} (${status.toLowerCase()})`}
      title={status}
      disabled={pending}
      onClick={handleClick}
      className={ROW_ACTION}
    >
      <LockOpen data-icon="inline-start" className="text-muted-foreground" />
      Unblock
    </Button>
  );
}
