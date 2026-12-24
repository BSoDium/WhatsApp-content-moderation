import { useState, type FormEvent, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from '@/components/ui/popover';
import { isRemoved, isUndoPending, mistakePrompt } from '@/lib/feedback';
import type { AuditLogEntry } from '@/lib/types';
import { FieldNote } from './FieldNote';
import { UndoSummary } from './UndoSummary';

const MAX_NOTE_LENGTH = 500;

interface MistakePopoverProps {
  entry: AuditLogEntry;
  // Whether the entry is already marked as a mistake.
  marked: boolean;
  // The button that opens it.
  trigger: ReactNode;
  onSubmit: (note?: string) => Promise<void>;
  onRemove: () => Promise<void>;
}

/** Tells Curtain a verdict was wrong. For a removed message it then stays open to show what was undone. */
export function MistakePopover({ trigger, entry, onSubmit, ...props }: MistakePopoverProps) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={16}
        aria-label={mistakePrompt(entry).title}
        className="w-80 max-w-[calc(100vw-2rem)] gap-3 rounded-2xl p-4"
        // Focusing the note would bring up a phone's keyboard over the text.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus();
        }}
      >
        <MistakeContent entry={entry} onSubmit={onSubmit} onClose={() => setOpen(false)} {...props} />
      </PopoverContent>
    </Popover>
  );
}

function MistakeContent({ entry, marked, onSubmit, onRemove, onClose }: Omit<MistakePopoverProps, 'trigger'> & { onClose: () => void }) {
  const [note, setNote] = useState((marked && entry.feedback?.note) || '');
  const [busy, setBusy] = useState<'submit' | 'remove' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const undo = entry.feedback?.undo;

  async function run(action: 'submit' | 'remove', send: () => Promise<void>): Promise<boolean> {
    setBusy(action);
    setError(null);
    try {
      await send();
      return true;
    } catch (err: unknown) {
      console.error("Couldn't send the feedback", err);
      setError(err instanceof Error ? err.message : String(err));
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function handleSubmit(event: FormEvent): Promise<void> {
    event.preventDefault();
    const sent = await run('submit', () => onSubmit(note.trim()));
    if (sent && !isRemoved(entry)) onClose();
  }

  async function handleRemove(): Promise<void> {
    if (await run('remove', onRemove)) onClose();
  }

  const failure = error && <FieldNote tone="error">{error}</FieldNote>;
  const spinner = <Loader2 className="animate-spin" aria-hidden="true" />;

  if (undo) {
    const pending = isUndoPending(undo);
    return (
      <>
        <PopoverTitle role="status">{pending ? 'Restoring message' : 'Message restored'}</PopoverTitle>
        <UndoSummary undo={undo} />
        {failure}
        {pending && (
          <Button className="rounded-full" disabled={busy !== null} onClick={() => run('submit', () => onSubmit())}>
            {busy && spinner}
            Try again
          </Button>
        )}
      </>
    );
  }

  const { title, description, submitLabel } = mistakePrompt(entry);
  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <PopoverTitle>{title}</PopoverTitle>
        <PopoverDescription>{description}</PopoverDescription>
      </div>
      <Input value={note} maxLength={MAX_NOTE_LENGTH} placeholder="Why? (optional)" aria-label="Why the verdict was wrong, optional" disabled={busy !== null} onChange={(event) => setNote(event.target.value)} />
      {failure}
      <div className="flex flex-col gap-1.5">
        <Button type="submit" className="rounded-full" disabled={busy !== null || (marked && note.trim() === (entry.feedback?.note ?? ''))}>
          {busy === 'submit' && spinner}
          {marked ? 'Save note' : submitLabel}
        </Button>
        {marked && (
          <Button type="button" variant="ghost" className="rounded-full" disabled={busy !== null} onClick={handleRemove}>
            {busy === 'remove' && spinner}
            Remove feedback
          </Button>
        )}
      </div>
    </form>
  );
}
