import { useState } from 'react';
import { Check, Copy, ScanSearch } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { formatCategory } from '@/lib/activity';
import type { AuditLogEntry } from '@/lib/types';
import { useClassifierTrace } from '@/lib/useClassifierTrace';
import { useCopyToClipboard } from '@/lib/useCopyToClipboard';
import { cn } from '@/lib/utils';
import { ActionBadge } from './ActionBadge';
import { ErrorBanner } from './ErrorBanner';
import { ModelExchangeCard } from './ModelExchangeCard';

function TraceContent({ entry }: { entry: AuditLogEntry }) {
  const { exchanges, error, reload } = useClassifierTrace(entry.id);
  const { canCopy, copied, copy } = useCopyToClipboard(JSON.stringify(exchanges, null, 2));
  const outcome = entry.reason && entry.category && entry.category !== 'none' ? `${formatCategory(entry.category)} — ${entry.reason}` : entry.reason;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="flex flex-col items-start gap-1.5">
        <p className="max-w-full break-words whitespace-pre-line">{entry.message}</p>
        <ActionBadge action={entry.action} flagged={entry.flagged} undo={entry.feedback?.undo} />
        {(outcome || entry.error) && <p className="max-w-full text-xs break-words text-muted-foreground">{outcome || entry.error}</p>}
      </div>
      {error && <ErrorBanner error={{ title: "Couldn't load what the model saw", description: error, retry: reload }} />}
      {!exchanges && !error && <Skeleton className="h-64 w-full shrink-0 rounded-2xl" />}
      {exchanges?.map((exchange, i) => <ModelExchangeCard key={i} exchange={exchange} />)}
      {exchanges && canCopy && (
        <Button variant="outline" size="sm" className="self-start" onClick={copy}>
          {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          {copied ? 'Copied' : 'Copy as JSON'}
        </Button>
      )}
    </div>
  );
}

/** Opens what the model was sent and answered for a message judged in debug mode. Shows nothing for any other. */
export function ClassifierTraceSheet({ entry, className }: { entry: AuditLogEntry; className?: string }) {
  const [open, setOpen] = useState(false);
  if (!entry.hasTrace) return null;

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className={cn('relative rounded-full text-muted-foreground after:absolute after:-inset-x-0.5 after:-inset-y-2 pointer-coarse:after:-inset-[9px]', className)}
          aria-label={`What the model saw for the message from ${entry.contactName}`}
          title="What the model saw"
        >
          <ScanSearch aria-hidden="true" />
        </Button>
      </SheetTrigger>
      <SheetContent className="gap-0 bg-background data-[side=right]:w-full data-[side=right]:sm:max-w-xl">
        <SheetHeader className="pt-[max(1rem,env(safe-area-inset-top))] pr-12">
          <SheetTitle>What the model saw</SheetTitle>
          <SheetDescription>Every request behind this verdict, exactly as sent.</SheetDescription>
        </SheetHeader>
        <TraceContent entry={entry} />
      </SheetContent>
    </Sheet>
  );
}
