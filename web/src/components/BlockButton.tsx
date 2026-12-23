import { useState } from 'react';
import { BlockMenu } from './BlockMenu';
import { RowAction } from './RowAction';

interface BlockButtonProps {
  contactName: string;
  onBlock: (unblockAt: number | null) => Promise<void>;
}

/** A contact row's way to block by hand. */
export function BlockButton({ contactName, onBlock }: BlockButtonProps) {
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
        <RowAction aria-label={`Block ${contactName}`} disabled={pending}>
          Block
        </RowAction>
      }
    />
  );
}
