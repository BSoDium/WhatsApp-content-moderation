import { useState } from 'react';
import { CircleAlert } from 'lucide-react';
import { Notice } from './Notice';
import { PillButton } from './PillButton';
import type { ControlError } from '@/lib/types';

/** Something that could not be loaded. A change that could not be saved goes to the save pill instead. */
export function ErrorBanner({ error }: { error: ControlError }) {
  const [retrying, setRetrying] = useState(false);
  const { title, description, retry } = error;

  async function handleRetry(): Promise<void> {
    setRetrying(true);
    try {
      await retry?.();
    } finally {
      setRetrying(false);
    }
  }

  return (
    <Notice
      tone="error"
      icon={CircleAlert}
      title={title}
      action={
        retry && (
          <PillButton disabled={retrying} onClick={handleRetry}>
            Retry
          </PillButton>
        )
      }
    >
      {description}
    </Notice>
  );
}
