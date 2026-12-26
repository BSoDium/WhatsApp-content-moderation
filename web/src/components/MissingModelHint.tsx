import { Check, Copy } from 'lucide-react';
import { pullCommand } from '@/lib/modelSettings';
import { useCopyToClipboard } from '@/lib/useCopyToClipboard';
import { cn } from '@/lib/utils';
import { PillButton } from './PillButton';

const ICON_MOTION = 'absolute transition-[opacity,scale] duration-200 ease-out';
const ICON_HIDDEN = 'scale-50 opacity-0';

/** The command that installs a model. Without clipboard access the button is left out and the text can still be selected. */
export function MissingModelHint({ model }: { model: string }) {
  const command = pullCommand(model);
  const { canCopy, copied, copy } = useCopyToClipboard(command);

  return (
    <>
      Not installed on this Ollama. Install it with:
      <div className={cn('mt-2 flex w-fit max-w-full items-center gap-2 rounded-[1.25rem] bg-foreground/5 py-1.5 pl-4', canCopy ? 'pr-1.5' : 'pr-4')}>
        <code className="min-w-0 font-mono text-xs leading-4.5 wrap-break-word select-all">{command}</code>
        {canCopy && (
          <PillButton size="icon-sm" className="px-0" aria-label={copied ? 'Copied' : 'Copy command'} onClick={copy}>
            <Copy className={cn(ICON_MOTION, copied && ICON_HIDDEN)} />
            <Check className={cn(ICON_MOTION, !copied && ICON_HIDDEN)} />
          </PillButton>
        )}
      </div>
    </>
  );
}
