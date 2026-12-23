import { useState } from 'react';
import { Ban } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { BlockMenu } from './BlockMenu';
import { ROW_ACTION } from './UnblockButton';

interface BlockButtonProps {
  contactName: string;
  onBlock: (unblockAt: number | null) => Promise<void>;
  className?: string;
}

/** A contact row's way to block by hand. */
export function BlockButton({ contactName, onBlock, className }: BlockButtonProps) {
  const [pending, setPending] = useState(false);

  async function handleBlock(unblockAt: number | null): Promise<void> {
    setPending(true);
    try {
      await onBlock(unblockAt);
    } finally {
      setPending(false);
    }
  }

  return (
    <BlockMenu
      title={`Block ${contactName}`}
      onBlock={handleBlock}
      trigger={
        <Button variant="secondary" size="sm" aria-label={`Block ${contactName}`} title="Block" disabled={pending} onClick={(event) => event.stopPropagation()} className={cn(ROW_ACTION, 'aria-expanded:bg-background dark:aria-expanded:bg-secondary', className)}>
          <Ban data-icon="inline-start" className="text-muted-foreground" />
          <span className="@max-lg:hidden">Block</span>
        </Button>
      }
    />
  );
}
