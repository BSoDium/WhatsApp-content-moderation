import { Check, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { pullCommand } from '@/lib/modelSettings';
import { useCopyToClipboard } from '@/lib/useCopyToClipboard';

export function MissingModelHint({ model }: { model: string }) {
  const command = pullCommand(model);
  const { copied, copy } = useCopyToClipboard(command);

  return (
    <>
      Not installed on this Ollama. Install it with:
      <div className="mt-1.5 flex w-fit max-w-full items-center gap-1 rounded-lg bg-foreground/5 py-1 pr-1 pl-2.5 font-mono text-xs">
        <code className="min-w-0 wrap-break-word">{command}</code>
        <Button type="button" variant="ghost" size="icon-xs" className="text-foreground/70 hover:bg-transparent hover:text-foreground" aria-label="Copy command" onClick={copy}>
          {copied ? <Check /> : <Copy />}
        </Button>
      </div>
    </>
  );
}
