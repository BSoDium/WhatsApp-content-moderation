import type { ReactNode } from 'react';
import { ChevronRight, type LucideIcon } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { cn } from '@/lib/utils';

const TONES = {
  info: { badge: 'bg-blue-500', role: 'status' },
  caution: { badge: 'bg-orange-500', role: 'status' },
  error: { badge: 'bg-red-500', role: 'alert' },
};

interface NoticeProps {
  tone: keyof typeof TONES;
  icon: LucideIcon;
  title: string;
  children: ReactNode;
  // Makes the whole notice a link to where it can be dealt with. `destination` is read out after the title.
  link?: { destination: string; onOpen: () => void };
  action?: ReactNode;
  className?: string;
}

/** A standing message about the app, drawn like the KPI tiles: a plain grey card where only the badge has a colour. */
export function Notice({ tone, icon: Icon, title, children, link, action, className }: NoticeProps) {
  const { badge, role } = TONES[tone];
  return (
    <Alert
      role={role}
      className={cn(
        'grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 rounded-2xl border-0 bg-group p-3 pr-4 text-foreground',
        link && 'transition-colors hover:bg-group-hover',
        className,
      )}
    >
      <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-full text-white @md:self-center', badge)} aria-hidden="true">
        <Icon className="size-5" strokeWidth={2.25} />
      </span>
      <div className="min-w-0 self-center">
        <AlertTitle className="text-[0.9375rem] leading-5 font-semibold">
          {link ? (
            <button
              type="button"
              onClick={link.onOpen}
              className="cursor-pointer text-left outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
            >
              {title}
              <span className="sr-only">, {link.destination}</span>
            </button>
          ) : (
            title
          )}
        </AlertTitle>
        <AlertDescription className="mt-0.5 text-sm leading-5 text-pretty wrap-break-word text-foreground/70">{children}</AlertDescription>
      </div>
      {/* Wrapped, because Alert switches to a two-column grid as soon as it has an icon as a direct child. */}
      {(link || action) && <div className="self-center">{link ? <ChevronRight className="size-5 text-foreground/50" aria-hidden="true" /> : action}</div>}
    </Alert>
  );
}
