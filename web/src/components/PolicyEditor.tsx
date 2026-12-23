import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { Check } from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';
import { GlassActionButton } from '@/components/liquid-glass/glass-action-button';
import { ErrorBanner } from './ErrorBanner';
import { Page } from './Page';
import { usePolicy } from '@/lib/useSettings';

interface PolicyEditorProps {
  isDesktop: boolean;
  // Null when there is no unsaved edit. Held by the app, so that a look at another tab doesn't throw the edit away.
  draft: string | null;
  onDraftChange: Dispatch<SetStateAction<string | null>>;
}

const SAVED_CONFIRMATION_MS = 2000;
// Outlasts the button's own reset, so it never greys out while it still reads "Saved".
const DISABLE_AFTER_SAVE_MS = SAVED_CONFIRMATION_MS + 400;

export function PolicyEditor({ isDesktop, draft, onDraftChange }: PolicyEditorProps) {
  const { text, loading, error, refresh, save } = usePolicy();
  const dirty = draft !== null;

  // Saving clears `dirty`; without this the button would grey out before it could show that it worked.
  const [confirming, setConfirming] = useState(false);
  const confirmingTimeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(confirmingTimeout.current), []);

  // The button reads success or failure from this promise, so a refused save has to reject; ErrorBanner says why.
  async function handleSave() {
    clearTimeout(confirmingTimeout.current);
    setConfirming(true);
    const sent = draft ?? text;
    if (!(await save(sent))) {
      setConfirming(false);
      throw new Error('Policy was not saved');
    }
    onDraftChange((current) => (current === sent ? null : current));
    confirmingTimeout.current = setTimeout(() => setConfirming(false), DISABLE_AFTER_SAVE_MS);
  }

  return (
    <Page label="Moderation policy" isDesktop={isDesktop}>
      {error && <ErrorBanner error={{ ...error, retry: refresh }} onDismiss={() => {}} />}
      <Textarea
        aria-label="Moderation policy"
        value={draft ?? text}
        onChange={(e) => onDraftChange(e.target.value === text ? null : e.target.value)}
        disabled={loading}
        rows={16}
        className="min-h-[50vh] flex-1 resize-none rounded-2xl border-transparent bg-group p-4 font-mono text-sm leading-relaxed dark:bg-group"
        placeholder="Flag anything that..."
      />
      <div className="flex items-center justify-end gap-3">
        {dirty && <p className="text-sm text-muted-foreground">Unsaved changes</p>}
        <GlassActionButton
          material="tinted"
          className="bg-primary text-primary-foreground dark:bg-neutral-700 dark:text-white"
          icon={<Check aria-hidden="true" />}
          pendingLabel="Saving"
          successLabel="Saved"
          errorLabel="Not saved, retry"
          resetAfter={SAVED_CONFIRMATION_MS}
          disabled={!confirming && (!dirty || draft.trim().length === 0)}
          onAction={handleSave}
        >
          Save
        </GlassActionButton>
      </div>
    </Page>
  );
}
