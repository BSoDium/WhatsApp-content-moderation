import { useEffect, useRef, useState } from 'react';
import { Input } from '@/components/ui/input';
import { amountIn, DURATION_UNITS, naturalUnit, toMs, type DurationUnit } from '@/lib/durationUnits';
import { GlassSelect } from './GlassSelect';

const UNIT_OPTIONS = DURATION_UNITS.map(({ name }) => ({ value: name, label: name }));

interface DurationInputProps {
  label: string;
  ms: number;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  onEdit: () => void;
  // Null when what was typed is not a number. False means it wasn't saved, which brings the saved value back.
  onCommit: (ms: number | null) => Promise<boolean>;
}

/** A length of time as an amount and a unit. Another unit shows the same length differently and saves nothing. */
export function DurationInput({ label, ms, disabled, invalid, describedBy, onEdit, onCommit }: DurationInputProps) {
  const [unit, setUnit] = useState<DurationUnit>(() => naturalUnit(ms));
  const [draft, setDraft] = useState(() => amountIn(unit, ms));
  const syncedMs = useRef(ms);

  // A live update from elsewhere only applies while there's no unsaved local edit.
  useEffect(() => {
    if (syncedMs.current === ms) return;
    if (draft === amountIn(unit, syncedMs.current)) {
      const nextUnit = naturalUnit(ms);
      setUnit(nextUnit);
      setDraft(amountIn(nextUnit, ms));
    }
    syncedMs.current = ms;
  }, [ms]);

  async function commit() {
    if (draft === amountIn(unit, ms)) return;
    const next = toMs(draft, unit);
    const saved = await onCommit(next);
    if (saved && next !== null) {
      syncedMs.current = next;
      setDraft(amountIn(unit, next));
    } else if (next !== null) {
      setDraft(amountIn(unit, ms));
    }
  }

  function changeUnit(next: DurationUnit) {
    const draftMs = toMs(draft, unit);
    setUnit(next);
    if (draftMs !== null) setDraft(amountIn(next, draftMs));
  }

  return (
    <div role="group" aria-label={label} className="flex gap-2">
      <Input
        type="number"
        inputMode="decimal"
        step="any"
        min={0}
        className="w-16 bg-background tabular-nums sm:w-18"
        aria-label={`${label}, in ${unit}`}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        value={draft}
        disabled={disabled}
        onChange={(event) => {
          setDraft(event.target.value);
          onEdit();
        }}
        onBlur={() => void commit()}
      />
      <GlassSelect label={`${label}, unit`} value={unit} options={UNIT_OPTIONS} disabled={disabled} className="w-27" onValueChange={(next) => changeUnit(next as DurationUnit)} />
    </div>
  );
}
