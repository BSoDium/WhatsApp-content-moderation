import { CircleAlert, ThumbsDown, ThumbsUp, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

const STAGGER_MS = 70;

function Bubble({ icon: Icon, order = 0, className }: { icon: LucideIcon; order?: number; className?: string }) {
  return (
    <span
      style={{ animationDelay: `${order * STAGGER_MS}ms` }}
      className={cn('flex size-9 animate-in items-center justify-center rounded-full bg-foreground/8 text-foreground duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] fill-mode-backwards fade-in zoom-in-50 motion-reduce:animate-none', className)}
    >
      <Icon className="size-4 stroke-[2.25]" aria-hidden="true" />
    </span>
  );
}

interface SuggestionNoticeProps {
  // A fault is announced and marked in red; the other kind only says what to do first.
  tone: 'fault' | 'unrated';
  title: string;
  detail: string;
}

/** Why there is no suggestion, in the place of the description. */
export function SuggestionNotice({ tone, title, detail }: SuggestionNoticeProps) {
  const isFault = tone === 'fault';
  return (
    <div role={isFault ? 'alert' : undefined} className="flex items-center gap-3 py-1.5">
      <span className="flex shrink-0 gap-1">
        {isFault ? (
          <Bubble icon={CircleAlert} className="bg-red-500/12 text-red-700 dark:text-destructive" />
        ) : (
          <>
            <Bubble icon={ThumbsUp} />
            <Bubble icon={ThumbsDown} order={1} />
          </>
        )}
      </span>
      <div className="min-w-0 wrap-break-word">
        <p className="font-medium text-foreground">{title}</p>
        <p className="first-letter:uppercase">{detail}</p>
      </div>
    </div>
  );
}
