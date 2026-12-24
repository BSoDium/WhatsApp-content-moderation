import { Check, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useCopyToClipboard } from '@/lib/useCopyToClipboard';
import { cn } from '@/lib/utils';
import { GlassPill } from './GlassPill';

const ICON_MOTION = 'absolute transition-[opacity,scale] duration-200 ease-out';
const ICON_HIDDEN = 'scale-50 opacity-0';

interface CopyPillProps {
  text: string;
  // What the button copies, for screen readers.
  label: string;
}

/** A line of code on glass with a copy button. Without clipboard access the button is left out and the text can still be selected. */
export function CopyPill({ text, label }: CopyPillProps) {
  const { canCopy, copied, copy } = useCopyToClipboard(text);

  return (
    <GlassPill className={cn('h-11 max-w-full gap-1 pl-5', canCopy ? 'pr-1.5' : 'pr-5')}>
      <code className="relative min-w-0 truncate font-mono text-sm text-foreground select-all">{text}</code>
      {canCopy && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="relative rounded-full text-muted-foreground after:absolute after:-inset-1.5 hover:bg-foreground/8 hover:text-foreground dark:hover:bg-foreground/12"
          aria-label={copied ? 'Copied' : label}
          onClick={copy}
        >
          <Copy className={cn(ICON_MOTION, copied && ICON_HIDDEN)} />
          <Check className={cn(ICON_MOTION, !copied && ICON_HIDDEN)} />
        </Button>
      )}
    </GlassPill>
  );
}
