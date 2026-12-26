import { useState } from 'react';
import { Check, Copy, ScanSearch, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { formatCategory, formatShortTimestamp, formatTimestamp } from '@/lib/activity';
import type { AuditLogEntry } from '@/lib/types';
import { useClassifierTrace } from '@/lib/useClassifierTrace';
import { useCopyToClipboard } from '@/lib/useCopyToClipboard';
import { cn } from '@/lib/utils';
import { ActionBadge } from './ActionBadge';
import { ErrorBanner } from './ErrorBanner';
import { ModelExchangeCard } from './ModelExchangeCard';

const ROUND_BUTTON = 'relative rounded-full bg-foreground/8 after:absolute after:-inset-1 hover:bg-foreground/12 dark:hover:bg-foreground/12';
const SKELETON_FILL = 'bg-foreground/10';

/** The message as its row in Activity shows it on a phone, in full. */
function JudgedMessage({ entry }: { entry: AuditLogEntry }) {
  const { contactName, createdAt, message, reason, category, error, action, flagged, feedback } = entry;
  return (
    <div className="flex flex-col items-start rounded-2xl bg-group p-4 leading-5">
      <div className="flex max-w-full items-center gap-2">
        <span className="truncate font-medium">{contactName}</span>
        <time dateTime={new Date(createdAt).toISOString()} title={formatTimestamp(createdAt)} className="shrink-0 text-xs text-group-muted-foreground">
          {formatShortTimestamp(createdAt)}
        </time>
      </div>
      <p className="max-w-full wrap-anywhere whitespace-pre-line">{message}</p>
      <div className="mt-2.5 flex max-w-full">
        <ActionBadge action={action} flagged={flagged} undo={feedback?.undo} />
      </div>
      {(reason || error) && (
        <p className="mt-1.5 max-w-full text-xs leading-4 wrap-anywhere text-group-muted-foreground">
          {reason && category && category !== 'none' && `${formatCategory(category)}: `}
          {reason || error}
        </p>
      )}
    </div>
  );
}

function ExchangeSkeleton() {
  return (
    <div aria-hidden="true">
      <div className="flex flex-col px-4 pb-2">
        <Skeleton className={cn('my-1 h-3 w-16', SKELETON_FILL)} />
        <Skeleton className={cn('my-0.5 h-3 w-36', SKELETON_FILL)} />
      </div>
      <div className="flex flex-col gap-4 rounded-2xl bg-group px-4 py-4.5">
        {['w-16', 'w-4/5', 'w-3/5', 'w-2/3', 'w-32', 'w-full', 'w-3/4'].map((width) => (
          <Skeleton key={width} className={cn('h-3', width, SKELETON_FILL)} />
        ))}
      </div>
    </div>
  );
}

function TraceContent({ entry }: { entry: AuditLogEntry }) {
  const { exchanges, error, reload } = useClassifierTrace(entry.id);
  const { canCopy, copied, copy } = useCopyToClipboard(JSON.stringify(exchanges, null, 2));
  const CopyIcon = copied ? Check : Copy;

  return (
    <>
      <SheetHeader className="flex-row items-start gap-2 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3">
        <div className="min-w-0 flex-1 pl-4">
          <SheetTitle className="text-lg leading-8 font-semibold">What the model saw</SheetTitle>
          <SheetDescription>What it was sent, and its answer.</SheetDescription>
        </div>
        {canCopy && (
          <Button type="button" variant="ghost" size="icon" className={ROUND_BUTTON} disabled={!exchanges} aria-label={copied ? 'Copied' : 'Copy everything as JSON'} title="Copy everything as JSON" onClick={copy}>
            <CopyIcon key={String(copied)} className="animate-in duration-200 zoom-in-50 fade-in-0 motion-reduce:animate-none" strokeWidth={2.25} aria-hidden="true" />
          </Button>
        )}
        <SheetClose asChild>
          <Button type="button" variant="ghost" size="icon" className={ROUND_BUTTON} aria-label="Close" title="Close">
            <X strokeWidth={2.5} aria-hidden="true" />
          </Button>
        </SheetClose>
      </SheetHeader>
      <div className="relative min-h-0 flex-1">
        <div className="flex h-full flex-col gap-6 overflow-y-auto overscroll-contain px-4 pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom))] *:shrink-0">
          <JudgedMessage entry={entry} />
          {error && <ErrorBanner error={{ title: "Couldn't load what the model saw", description: error, retry: reload }} />}
          {!exchanges && !error && <ExchangeSkeleton />}
          {exchanges && (
            <div className="flex animate-in flex-col gap-6 duration-200 fade-in-0 motion-reduce:animate-none">
              {exchanges.map((exchange, i) => (
                <ModelExchangeCard key={i} exchange={exchange} />
              ))}
            </div>
          )}
        </div>
        <div className="pointer-events-none absolute inset-x-0 top-0 h-4 bg-linear-to-b from-background to-transparent" aria-hidden="true" />
      </div>
    </>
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
      <SheetContent showCloseButton={false} className="gap-0 bg-background data-[side=right]:w-full data-[side=right]:sm:max-w-xl">
        <TraceContent entry={entry} />
      </SheetContent>
    </Sheet>
  );
}
