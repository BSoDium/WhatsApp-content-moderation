import { useRef, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { useGlideSize } from '@/lib/useGlideSize';
import { cn } from '@/lib/utils';

const TURN_DEG = 360;

interface PillLabelProps {
  icon: LucideIcon;
  label: string;
  // One full turn back for each, to answer a press that changes nothing else.
  turns?: number;
}

/** What a `PillButton` says. The pill glides to the width of a new label. */
export function PillLabel({ icon: Icon, label, turns = 0 }: PillLabelProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState({ label, changed: false });
  if (shown.label !== label) setShown({ label, changed: true });
  useGlideSize(ref, 'width', label);

  return (
    <span ref={ref} className="inline-flex justify-center">
      <span key={label} className={cn('inline-flex shrink-0 items-center gap-1.5', shown.changed && 'animate-in duration-300 fade-in zoom-in-90')}>
        <Icon style={{ rotate: `${-turns * TURN_DEG}deg` }} className="transition-[rotate] duration-500 ease-out motion-reduce:transition-none" aria-hidden="true" />
        {label}
      </span>
    </span>
  );
}
