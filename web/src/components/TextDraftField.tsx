import { useId } from 'react';
import type { ReactNode } from 'react';
import { Textarea } from '@/components/ui/textarea';
import type { TextDraft } from '@/lib/useTextDraft';
import { FieldNote } from './FieldNote';
import { SaveButton } from './SaveButton';

interface TextDraftFieldProps {
  title: string;
  description: ReactNode;
  placeholder: string;
  rows: number;
  maxLength?: number;
  draft: TextDraft;
}

/** A longer text with its own Save button. */
export function TextDraftField({ title, description, placeholder, rows, maxLength, draft }: TextDraftFieldProps) {
  const statusId = useId();
  return (
    <>
      <p className="font-medium leading-6">{title}</p>
      <p className="mt-0.5 text-sm text-foreground/70">{description}</p>
      <Textarea
        className="mt-3 bg-background"
        rows={rows}
        maxLength={maxLength}
        placeholder={placeholder}
        aria-label={title}
        value={draft.text}
        disabled={draft.state === 'saving'}
        aria-describedby={statusId}
        onChange={(event) => draft.edit(event.target.value)}
      />
      <div className="mt-2 flex items-center justify-between gap-3">
        <div id={statusId} className="min-h-[1.25em] min-w-0 text-sm text-muted-foreground">
          {draft.failure ? <FieldNote tone="error">Not saved. {draft.failure}</FieldNote> : draft.dirty && draft.state !== 'saving' && 'Unsaved changes'}
        </div>
        <SaveButton state={draft.state} canSave={draft.dirty} onClick={draft.save} />
      </div>
    </>
  );
}
