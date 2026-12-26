import { useLayoutEffect, useRef, useState, type ComponentProps, type FormEvent, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from '@/components/ui/popover';
import { FLOATING_CARD } from '@/lib/floatingCard';
import { isRemoved, isUndoPending, mistakePrompt, undoTitle } from '@/lib/feedback';
import { trackSave } from '@/lib/saveFeedback';
import type { AuditLogEntry } from '@/lib/types';
import { useFrozenWhile } from '@/lib/useFrozenWhile';
import { cn } from '@/lib/utils';
import { FieldNote } from './FieldNote';
import { SmoothHeight } from './SmoothHeight';
import { UndoSummary } from './UndoSummary';

const MAX_NOTE_LENGTH = 500;
const CONTROL_HEIGHT = 'h-9 pointer-coarse:h-11';
// The quiet look of `GlassActionPill` with nothing to save.
const NOTHING_TO_SAVE = 'disabled:bg-foreground/8 disabled:text-foreground/45 disabled:opacity-100';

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
export function MistakePopover({ trigger, entry, ...props }: MistakePopoverProps) {
  const prompt = mistakePrompt(entry);
  const [open, setOpen] = useState(false);
  // Each opening starts afresh, even one that interrupts the closing animation.
  const [visit, setVisit] = useState(0);
  const undo = entry.feedback?.undo;

  function handleOpenChange(next: boolean): void {
    setOpen(next);
    if (next) setVisit((current) => current + 1);
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={16}
        // Without it the popover stays afloat over the header once its row has scrolled away.
        hideWhenDetached
        aria-label={undo ? undoTitle(undo) : (props.marked && prompt.markedTitle) || prompt.title}
        className={cn('w-80 max-w-[calc(100vw-2rem)]', FLOATING_CARD)}
        // Focusing the note would bring up a phone's keyboard over the text.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus();
        }}
      >
        <SmoothHeight key={visit}>
          <MistakeContent entry={entry} onClose={() => setOpen(false)} {...props} />
        </SmoothHeight>
      </PopoverContent>
    </Popover>
  );
}

// Dimmed rather than disabled while it works, because a disabled button drops the keyboard focus.
function ActionButton({ working, busy, className, children, ...props }: ComponentProps<typeof Button> & { working: boolean; busy: boolean }) {
  return (
    <Button className={cn('relative rounded-full', CONTROL_HEIGHT, busy && 'pointer-events-none opacity-50', className)} aria-disabled={busy} {...props}>
      {working && <Loader2 className="absolute animate-spin" strokeWidth={2.5} aria-hidden="true" />}
      <span className={cn('transition-opacity', working && 'opacity-0')}>{children}</span>
    </Button>
  );
}

type Request = 'submit' | 'retry' | 'remove';

function MistakeContent({ entry: latestEntry, marked: latestMarked, onSubmit, onRemove, onClose }: Omit<MistakePopoverProps, 'trigger'> & { onClose: () => void }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState<Request | null>(null);
  const [error, setError] = useState<string | null>(null);
  const removed = isRemoved(latestEntry);
  // A form that closes once it is sent must not turn into the next one on its way out.
  const frozen = busy !== null && !removed;
  const entry = useFrozenWhile(latestEntry, frozen);
  const marked = useFrozenWhile(latestMarked, frozen);
  const [note, setNote] = useState((marked && entry.feedback?.note) || '');
  const undo = entry.feedback?.undo;
  const showsRetry = Boolean(undo && isUndoPending(undo) && busy !== 'submit');

  // The focused control goes away as the form gives way to the summary, and "Try again" once all is done.
  useLayoutEffect(() => {
    if (document.activeElement === document.body) rootRef.current?.closest<HTMLElement>('[role="dialog"]')?.focus();
  }, [undo, showsRetry]);

  async function run(request: Request, send: () => Promise<void>): Promise<void> {
    if (busy) return;
    setBusy(request);
    setError(null);
    try {
      await send();
      if (removed) setBusy(null);
      else onClose();
    } catch (err: unknown) {
      if (!rootRef.current) return reportAfterClosing(err, send);
      console.error("Couldn't send the feedback", err);
      setError(err instanceof Error ? err.message : String(err));
      setBusy(null);
    }
  }

  // The popover was dismissed before the answer came, so the failure goes to the app's save pill, whose Retry sends it again.
  function reportAfterClosing(err: unknown, send: () => Promise<void>): void {
    let reported = false;
    void trackSave({
      key: `feedback-${entry.id}`,
      failureMessage: "Your feedback wasn't saved",
      run: async () => {
        if (reported) return send();
        reported = true;
        throw err;
      },
      confirm: false,
    });
  }

  function handleSubmit(event: FormEvent): void {
    event.preventDefault();
    void run('submit', () => onSubmit(note.trim()));
  }

  const failure = error && (
    <FieldNote tone="error">
      {undo ? "That didn't work" : "Your feedback wasn't saved"}
      <p className="text-xs leading-4 text-muted-foreground">{error}</p>
    </FieldNote>
  );
  const { title, markedTitle, description, submitLabel } = mistakePrompt(entry);

  return (
    <div ref={rootRef} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        {/* One element throughout, so that a screen reader reads out the change to "Message restored". */}
        <PopoverTitle role="status">{undo ? undoTitle(undo) : (marked && markedTitle) || title}</PopoverTitle>
        {!undo && <PopoverDescription>{description}</PopoverDescription>}
      </div>
      {undo ? (
        <div className="flex animate-in flex-col gap-3 duration-300 fade-in-0 motion-reduce:animate-none">
          <UndoSummary undo={undo} working={busy === 'submit'} />
          {failure}
          {showsRetry && (
            <ActionButton type="button" working={busy === 'retry'} busy={busy !== null} onClick={() => run('retry', () => onSubmit())}>
              Try again
            </ActionButton>
          )}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <Input className={cn('rounded-full px-3.5 pointer-coarse:px-4', CONTROL_HEIGHT)} value={note} maxLength={MAX_NOTE_LENGTH} placeholder="Why? (optional)" aria-label="Why the verdict was wrong, optional" readOnly={busy !== null} onChange={(event) => setNote(event.target.value)} />
          {failure}
          <div className="flex gap-2 *:flex-1">
            {marked && (
              <ActionButton type="button" variant="secondary" className="dark:bg-foreground/10 dark:hover:bg-foreground/15" working={busy === 'remove'} busy={busy !== null} onClick={() => run('remove', onRemove)}>
                Remove feedback
              </ActionButton>
            )}
            <ActionButton type="submit" className={NOTHING_TO_SAVE} working={busy === 'submit'} busy={busy !== null} disabled={marked && note.trim() === (entry.feedback?.note ?? '')}>
              {marked ? 'Save note' : submitLabel}
            </ActionButton>
          </div>
        </form>
      )}
    </div>
  );
}
