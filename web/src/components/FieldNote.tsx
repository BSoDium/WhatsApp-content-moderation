import type { ReactNode } from 'react';
import { CircleAlert, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/utils';

const TONES = {
  caution: { icon: TriangleAlert, text: 'text-foreground', iconColor: 'text-orange-600 dark:text-orange-500', role: undefined },
  error: { icon: CircleAlert, text: 'text-red-700 dark:text-destructive', iconColor: undefined, role: 'alert' },
};

interface FieldNoteProps {
  tone: keyof typeof TONES;
  // Lets the control point at it with `aria-describedby`.
  id?: string;
  children: ReactNode;
}

/** A remark about one control, under its description. */
export function FieldNote({ tone, id, children }: FieldNoteProps) {
  const { icon: Icon, text, iconColor, role } = TONES[tone];
  return (
    <div id={id} role={role} className={cn('flex items-start gap-1.5 text-sm leading-5', text)}>
      <Icon className={cn('mt-0.5 size-4 shrink-0', iconColor)} aria-hidden="true" />
      <div className="min-w-0 wrap-break-word">{children}</div>
    </div>
  );
}
