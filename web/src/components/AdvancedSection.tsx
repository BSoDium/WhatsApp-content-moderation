import { useId, useState, type ReactNode } from 'react';
import { AnimatePresence } from 'motion/react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { BannerReveal } from './BannerReveal';
import { FieldNote } from './FieldNote';

interface AdvancedSectionProps {
  // What is inside, for someone deciding whether to look.
  description: string;
  // Something inside that needs a look, or changes what the rest of the page says. Shown while closed.
  attention?: string;
  children: ReactNode;
}

/** Holds what most people never need, closed until asked for. */
export function AdvancedSection({ description, attention, children }: AdvancedSectionProps) {
  const [open, setOpen] = useState(false);
  const contentId = useId();

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? contentId : undefined}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-4 rounded-2xl bg-group px-4 py-3.5 text-left transition-colors outline-none hover:bg-group-hover focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span className="min-w-0 flex-1">
          <span className="block leading-6 font-medium">Advanced</span>
          <span className="mt-0.5 block text-sm text-foreground/70">{description}</span>
          {attention && !open && (
            <span className="mt-2 block">
              <FieldNote tone="caution">{attention}</FieldNote>
            </span>
          )}
        </span>
        <ChevronDown className={cn('size-5 shrink-0 text-muted-foreground transition-transform duration-350 motion-reduce:transition-none', open && 'rotate-180')} aria-hidden="true" />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <BannerReveal key="content" spacing="1.5rem">
            <div id={contentId}>{children}</div>
          </BannerReveal>
        )}
      </AnimatePresence>
    </div>
  );
}
