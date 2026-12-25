import { useId, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { Separator } from '@/components/ui/separator';
import { useDisclosure } from '@/lib/useDisclosure';
import { cn } from '@/lib/utils';
import { FieldNote } from './FieldNote';

interface AdvancedSectionProps {
  // What is inside, for someone deciding whether to look.
  description: string;
  // Something inside that needs a look, or changes what the rest of the page says. Shown while closed.
  attention?: string;
  children: ReactNode;
}

// Until `useDisclosure` takes over, in the same frame. Constant, so a re-render doesn't put it back.
const INITIAL_STYLE = { height: 0 };

/** A card that grows to show what most people never need, closed until asked for. */
export function AdvancedSection({ description, attention, children }: AdvancedSectionProps) {
  const { open, rendered, contentRef, toggle } = useDisclosure();
  const contentId = useId();

  return (
    <section aria-label="Advanced" className="rounded-2xl bg-group">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={rendered ? contentId : undefined}
        onClick={toggle}
        className="group/advanced flex w-full items-center gap-4 rounded-2xl px-4 py-3.5 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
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
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-foreground/8 transition-colors group-hover/advanced:bg-foreground/12">
          <ChevronDown className={cn('size-4 transition-transform duration-450 motion-reduce:transition-none', open && 'rotate-180')} aria-hidden="true" />
        </span>
      </button>
      {rendered && (
        <div ref={contentRef} id={contentId} inert={!open} className="px-4" style={INITIAL_STYLE}>
          <Separator />
          {children}
        </div>
      )}
    </section>
  );
}
