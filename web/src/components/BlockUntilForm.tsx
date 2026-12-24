import { useId, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { defaultCustomEnd, fromDateTimeInput, toDateTimeInput } from '@/lib/blockEnd';
import { FieldNote } from './FieldNote';

interface BlockUntilFormProps {
  // The end being changed, when there is one.
  currentEnd?: number | null;
  submitLabel: string;
  onSubmit: (unblockAt: number) => void;
}

/** A date and time of one's own choosing. The browser's own picker, which phones show full size. */
export function BlockUntilForm({ currentEnd = null, submitLabel, onSubmit }: BlockUntilFormProps) {
  const inputId = useId();
  const noteId = useId();
  const [value, setValue] = useState(() => toDateTimeInput(currentEnd ?? defaultCustomEnd(Date.now())));
  const [earliest] = useState(() => toDateTimeInput(Date.now()));
  const [past, setPast] = useState(false);
  const end = fromDateTimeInput(value);

  function handleSubmit(event: FormEvent): void {
    event.preventDefault();
    if (end === null) return;
    if (end <= Date.now()) setPast(true);
    else onSubmit(end);
  }

  return (
    // The browser's own validation bubble would name the limit in its own format; the note below does it instead.
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-2">
      <Label htmlFor={inputId}>Until</Label>
      <Input
        id={inputId}
        type="datetime-local"
        min={earliest}
        value={value}
        aria-invalid={past || undefined}
        aria-describedby={past ? noteId : undefined}
        onChange={(event) => {
          setValue(event.target.value);
          setPast(false);
        }}
      />
      {past && (
        <FieldNote tone="error" id={noteId}>
          Pick a time in the future.
        </FieldNote>
      )}
      <Button type="submit" disabled={end === null} className="rounded-full">
        {submitLabel}
      </Button>
    </form>
  );
}
