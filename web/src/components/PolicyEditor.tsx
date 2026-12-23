import { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { GlassActionButton } from '@/components/liquid-glass/glass-action-button';
import { ErrorBanner } from './ErrorBanner';
import { usePolicy } from '@/lib/useSettings';

interface PolicyEditorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  skipInitialAnimation?: boolean;
}

const SAVED_CONFIRMATION_MS = 2000;
// Outlasts the button's own reset, so it never greys out while it still reads "Saved".
const DISABLE_AFTER_SAVE_MS = SAVED_CONFIRMATION_MS + 400;

export function PolicyEditor({ open, onOpenChange, skipInitialAnimation }: PolicyEditorProps) {
  const { text, loading, error, refresh, save } = usePolicy({ open });
  const [draft, setDraft] = useState(text);
  // The last server text this draft synced from, to tell "no local edit" from "edit in progress".
  const lastSyncedText = useRef(text);

  // A live update only applies when there's no unsaved local edit.
  useEffect(() => {
    if (draft === lastSyncedText.current) setDraft(text);
    lastSyncedText.current = text;
  }, [text]);

  const dirty = draft !== text;

  // Saving clears `dirty`; without this the button would grey out before it could show that it worked.
  const [confirming, setConfirming] = useState(false);
  const confirmingTimeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(confirmingTimeout.current), []);

  // The button reads success or failure from this promise, so a refused save has to reject; ErrorBanner says why.
  async function handleSave() {
    clearTimeout(confirmingTimeout.current);
    setConfirming(true);
    if (!(await save(draft))) {
      setConfirming(false);
      throw new Error('Policy was not saved');
    }
    lastSyncedText.current = draft.trim();
    setDraft(draft.trim());
    confirmingTimeout.current = setTimeout(() => setConfirming(false), DISABLE_AFTER_SAVE_MS);
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        size="wide"
        className="gap-0"
        aria-describedby="policy-editor-description"
        resizable={{ id: 'policy-editor', defaultWidth: 640, min: 420, max: 1000, label: 'Resize policy editor' }}
        skipInitialAnimation={skipInitialAnimation}
      >
        <SheetHeader className="border-b border-border">
          <SheetTitle>Moderation policy</SheetTitle>
          <SheetDescription id="policy-editor-description">
            The rules every message is judged against, across every monitored contact. Add contact-specific nuance from that contact's own detail panel instead of here.
          </SheetDescription>
        </SheetHeader>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
          {error && <ErrorBanner error={{ ...error, retry: refresh }} onDismiss={() => {}} />}
          <Textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            disabled={loading}
            rows={16}
            className="min-h-[50vh] flex-1 font-mono text-sm"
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
        </div>
      </SheetContent>
    </Sheet>
  );
}
