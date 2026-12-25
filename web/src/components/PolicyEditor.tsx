import type { Dispatch, SetStateAction } from 'react';
import { Textarea } from '@/components/ui/textarea';
import { ErrorBanner } from './ErrorBanner';
import { FieldNote } from './FieldNote';
import { GhostSwap } from './GhostSwap';
import { Page } from './Page';
import { PolicyGhost } from './PageGhosts';
import { SaveButton } from './SaveButton';
import { SuggestRule } from './SuggestRule';
import { useSaveButton } from '@/lib/useSaveButton';
import { usePolicy } from '@/lib/useSettings';

interface PolicyEditorProps {
  isDesktop: boolean;
  // See `GhostSwap`.
  ghosted?: boolean;
  // Null when there is no unsaved edit. Held by the app, so that a look at another tab doesn't throw the edit away.
  draft: string | null;
  onDraftChange: Dispatch<SetStateAction<string | null>>;
  contactName?: (contactId: string) => string | undefined;
}

export function PolicyEditor({ isDesktop, ghosted = false, draft, onDraftChange, contactName }: PolicyEditorProps) {
  const { text, loading, error, refresh, save } = usePolicy();
  const dirty = draft !== null;

  const saveButton = useSaveButton();

  async function handleSave() {
    const sent = draft ?? text;
    if (await saveButton.run(() => save(sent))) onDraftChange((current) => (current === sent ? null : current));
  }

  return (
    <Page label="Moderation policy" isDesktop={isDesktop}>
      {error && <ErrorBanner error={{ title: "Couldn't load the policy", description: error, retry: refresh }} />}
      <GhostSwap ghosted={ghosted} ready={!loading} ghost={<PolicyGhost />}>
        <Textarea
          aria-label="Moderation policy"
          value={draft ?? text}
          onChange={(e) => {
            if (saveButton.state === 'error') saveButton.reset();
            onDraftChange(e.target.value === text ? null : e.target.value);
          }}
          disabled={loading}
          rows={16}
          className="min-h-[50vh] flex-1 resize-none rounded-2xl border-transparent bg-group p-4 pr-[max(1rem,100%-96ch)] font-mono text-sm leading-relaxed dark:bg-group"
          placeholder="Flag anything that..."
        />
        <div className="flex items-center justify-end gap-3">
          {saveButton.reason ? <FieldNote tone="error">Not saved. {saveButton.reason}</FieldNote> : dirty && saveButton.state !== 'saving' && <p className="text-sm text-muted-foreground">Unsaved changes</p>}
          <SaveButton state={saveButton.state} canSave={dirty && draft.trim().length > 0} onClick={handleSave} />
        </div>
        <div className="rounded-2xl bg-group p-4">
          <SuggestRule
            scope="global"
            // The policy is never empty, so an empty text means it isn't loaded.
            savedRule={text || null}
            draft={draft}
            disabled={loading || saveButton.state === 'saving'}
            contactName={contactName}
            onDraft={(rule) => {
              saveButton.reset();
              onDraftChange(rule === text ? null : rule);
            }}
          />
        </div>
      </GhostSwap>
    </Page>
  );
}
