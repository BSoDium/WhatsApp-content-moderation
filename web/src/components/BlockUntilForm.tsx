import { useId, useState, type ComponentProps, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { defaultCustomEnd, describeDistance, fromDateTimeInput, toDateTimeInput } from '@/lib/blockEnd';
import { FieldNote } from './FieldNote';

interface BlockUntilFormProps {
  // The end being changed, when there is one.
  currentEnd?: number | null;
  submitLabel: string;
  onSubmit: (unblockAt: number) => void;
}

// Without a limit, Chrome leaves room for a year of six digits.
const LATEST_DATE = '9999-12-31';

function isPast(ms: number): boolean {
  return ms <= Date.now();
}

/** A date and time of one's own choosing. The browser's own pickers, which phones show full size. */
export function BlockUntilForm({ currentEnd = null, submitLabel, onSubmit }: BlockUntilFormProps) {
  const noteId = useId();
  const [openedAt] = useState(() => Date.now());
  const [initialDate, initialTime] = toDateTimeInput(currentEnd ?? defaultCustomEnd(openedAt)).split('T');
  const [date, setDate] = useState(initialDate);
  const [time, setTime] = useState(initialTime);
  const [past, setPast] = useState(false);
  const end = fromDateTimeInput(`${date}T${time}`);
  const described = { 'aria-invalid': past || undefined, 'aria-describedby': noteId };

  function handleSubmit(event: FormEvent): void {
    event.preventDefault();
    if (end === null) return;
    if (isPast(end)) setPast(true);
    else onSubmit(end);
  }

  return (
    // The browser's own validation bubble would name the limit in its own format; the note below does it instead.
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-2.5">
      <div className="rounded-xl bg-foreground/5 pr-1.5 pl-3">
        <PickerRow
          label="Date"
          type="date"
          min={toDateTimeInput(openedAt).split('T')[0]}
          max={LATEST_DATE}
          value={date}
          onChange={(event) => {
            setDate(event.target.value);
            setPast(false);
          }}
          {...described}
        />
        <div className="h-px bg-border" />
        <PickerRow
          label="Time"
          type="time"
          value={time}
          onChange={(event) => {
            setTime(event.target.value);
            setPast(false);
          }}
          {...described}
        />
      </div>
      <div id={noteId} className="px-0.5">
        {past ? <FieldNote tone="error">Pick a time in the future.</FieldNote> : <p className="leading-5 text-muted-foreground">{end === null ? 'Choose a date and a time.' : describeDistance(end, openedAt)}</p>}
      </div>
      <Button type="submit" disabled={end === null} className="h-9 rounded-full font-semibold">
        {submitLabel}
      </Button>
    </form>
  );
}

function PickerRow({ label, ...props }: { label: string } & ComponentProps<typeof Input>) {
  const id = useId();
  return (
    <div className="flex min-h-11 items-center justify-between gap-3">
      <Label htmlFor={id} className="text-base font-normal md:text-sm">
        {label}
      </Label>
      {/* Chrome's picker button is stretched over the whole capsule, so a click anywhere on it opens the picker. */}
      <Input
        id={id}
        className="relative w-auto min-w-24 cursor-pointer rounded-full border-transparent bg-foreground/8 px-3 text-center font-medium dark:bg-foreground/10 [&::-webkit-datetime-edit]:justify-center [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:size-full [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0"
        {...props}
      />
    </div>
  );
}
