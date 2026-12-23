import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { Textarea } from '@/components/ui/textarea';
import { GlassActionPill } from './GlassActionPill';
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
const SAVE_LABELS = { idle: 'Save', saving: 'Saving…', saved: 'Saved', error: 'Retry' };

export function PolicyEditor({ isDesktop, draft, onDraftChange }: PolicyEditorProps) {
  const { text, loading, error, refresh, save } = usePolicy();
  const dirty = draft !== null;

  const [saveState, setSaveState] = useState<keyof typeof SAVE_LABELS>('idle');
  const savedConfirmationTimeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(savedConfirmationTimeout.current), []);

  async function handleSave() {
    const sent = draft ?? text;
    setSaveState('saving');
    if (!(await save(sent))) {
      setSaveState('error');
      return;
    }
    onDraftChange((current) => (current === sent ? null : current));
    setSaveState('saved');
    savedConfirmationTimeout.current = setTimeout(() => setSaveState('idle'), SAVED_CONFIRMATION_MS);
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
        className="min-h-[50vh] flex-1 resize-none rounded-2xl border-transparent bg-group p-4 pr-[max(1rem,100%-96ch)] font-mono text-sm leading-relaxed dark:bg-group"
        placeholder="Flag anything that..."
      />
      <div className="flex items-center justify-end gap-3">
        {dirty && <p className="text-sm text-muted-foreground">Unsaved changes</p>}
        <GlassActionPill
          disabled={saveState !== 'idle' ? saveState !== 'error' : !dirty || draft.trim().length === 0}
          aria-busy={saveState === 'saving'}
          onClick={handleSave}
        >
          {SAVE_LABELS[saveState]}
        </GlassActionPill>
      </div>
    </Page>
  );
}
