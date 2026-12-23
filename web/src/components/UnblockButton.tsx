import { useState } from 'react';
import { blockedLabel } from '@/lib/blockEnd';
import { RowAction } from './RowAction';

interface UnblockButtonProps {
  blockedUntil: number | null;
  contactName: string;
  onUnblock: () => Promise<void>;
}

export function UnblockButton({ blockedUntil, contactName, onUnblock }: UnblockButtonProps) {
  const [pending, setPending] = useState(false);
  const status = blockedLabel(blockedUntil);

  async function handleClick(): Promise<void> {
    setPending(true);
    try {
      await onUnblock();
    } finally {
      setPending(false);
    }
  }

  return (
    <RowAction aria-label={`Unblock ${contactName} (${status.toLowerCase()})`} title={status} disabled={pending} onClick={handleClick}>
      Unblock
    </RowAction>
  );
}
