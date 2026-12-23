import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { pullCommand } from '@/lib/modelSettings';

const COPIED_FEEDBACK_MS = 2000;

export function MissingModelHint({ model }: { model: string }) {
  const [copied, setCopied] = useState(false);
  const command = pullCommand(model);

  async function copy() {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      setTimeout(() => setCopied(false), COPIED_FEEDBACK_MS);
    } catch {
      setCopied(false);
    }
  }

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
