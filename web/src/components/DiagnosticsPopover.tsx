import type { ReactNode } from 'react';
import { Dialog } from 'radix-ui';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';
import { DirectAccessWarning } from '@/components/DirectAccessWarning';
import { DirectConnection } from '@/components/DirectConnection';
import { GlassMorph } from '@/components/GlassMorph';
import { SignedInUser } from '@/components/SignedInUser';
import { TailscaleLogo } from '@/components/TailscaleLogo';
import { formatElapsed } from '@/lib/duration';
import type { ServerStatus, SignedInUser as SignedInUserData, WhatsAppStatus } from '@/lib/types';
import { useMediaQuery } from '@/lib/useMediaQuery';
import { useNow } from '@/lib/useNow';
import { useServerStatus } from '@/lib/useServerStatus';
import { TITLE_BAR_MORPH } from '@/lib/paneMotion';
import { cn } from '@/lib/utils';

const CLOCK_TICK_MS = 1000;
const DESKTOP_QUERY = '(min-width: 1024px)';

interface DiagnosticsPopoverProps {
  // null = connected directly, with no Tailscale identity to show.
  user: SignedInUserData | null;
  lastRefreshedAt: number | null;
  streamLive: boolean;
  // In an installed app's title bar, where the pill has to stay level with the window buttons.
  compact?: boolean;
}

interface WhatsAppLabel {
  label: string;
  variant: 'default' | 'secondary' | 'destructive';
}

const WHATSAPP_LABELS: Record<WhatsAppStatus, WhatsAppLabel> = {
  open: { label: 'Connected', variant: 'default' },
  connecting: { label: 'Connecting', variant: 'secondary' },
  reconnecting: { label: 'Reconnecting', variant: 'secondary' },
  offline: { label: 'Offline', variant: 'destructive' },
  'logged-out': { label: 'Logged out', variant: 'destructive' },
  'awaiting-link': { label: 'Needs linking', variant: 'destructive' },
};

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right">{children}</dd>
    </div>
  );
}

/** Holds a row's place until the status arrives, so the panel opens at its full height. */
function LoadingRow({ label }: { label: string }) {
  return (
    <Row label={label}>
      <Skeleton className="h-4 w-16" />
    </Row>
  );
}

function WhatsAppRow({ status, now }: { status: ServerStatus['whatsapp']; now: number }) {
  const { label, variant } = WHATSAPP_LABELS[status.status];
  return (
    <Row label="WhatsApp">
      <span className="flex items-center justify-end gap-2">
        <span className="text-xs text-muted-foreground tabular-nums">{formatElapsed(now - status.since)}</span>
        <Badge variant={variant}>{label}</Badge>
      </span>
    </Row>
  );
}

function DiagnosticsBody({ user, lastRefreshedAt, streamLive }: DiagnosticsPopoverProps) {
  const { status, failed, clockSkewMs } = useServerStatus();
  const loading = !status && !failed;
  const localNow = useNow(CLOCK_TICK_MS);
  const now = localNow + clockSkewMs;

  return (
    <>
      {user ? (
        <div className="flex min-w-0 flex-col gap-2">
          <p className="text-xs text-muted-foreground/70">Authenticated through Tailscale</p>
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-border p-2 text-foreground" aria-hidden="true">
              <TailscaleLogo className="size-full" />
            </span>
            <div className="min-w-0">
              <Dialog.Title className="truncate font-semibold">{user.name}</Dialog.Title>
              <p className="truncate text-sm text-muted-foreground">{user.login}</p>
            </div>
          </div>
        </div>
      ) : (
        <>
          <Dialog.Title className="sr-only">Direct connection</Dialog.Title>
          <DirectAccessWarning />
        </>
      )}
      <Separator />
      <dl className="flex flex-col gap-2 text-sm">
        {user?.tailnet && (
          <Row label="Tailnet">
            <span className="truncate font-mono text-xs">{user.tailnet}</span>
          </Row>
        )}
        {status && <WhatsAppRow status={status.whatsapp} now={now} />}
        {loading && <LoadingRow label="WhatsApp" />}
        <Row label="Live updates">
          <Badge variant={streamLive ? 'default' : 'secondary'}>{streamLive ? 'Streaming' : 'Polling'}</Badge>
        </Row>
        <Row label="Last refresh">
          <span className="tabular-nums">{lastRefreshedAt ? `${formatElapsed(localNow - lastRefreshedAt)} ago` : '—'}</span>
        </Row>
        {status && (
          <>
            <Row label="Uptime">
              <span className="tabular-nums">{formatElapsed(now - status.startedAt)}</span>
            </Row>
            <Row label="Version">
              <span className="font-mono text-xs">{status.version}</span>
            </Row>
          </>
        )}
        {loading && (
          <>
            <LoadingRow label="Uptime" />
            <LoadingRow label="Version" />
          </>
        )}
      </dl>
      {failed && <p className="text-xs text-destructive">Couldn't reach the server for a status update.</p>}
    </>
  );
}

export function DiagnosticsPopover(props: DiagnosticsPopoverProps) {
  const isDesktop = useMediaQuery(DESKTOP_QUERY);

  return (
    <GlassMorph
      align={isDesktop ? 'start' : 'end'}
      triggerLabel={props.user ? `${props.user.name} — session and diagnostics` : 'Direct connection, not access-restricted — session and diagnostics'}
      pill={
        <span className={cn('flex min-w-0 items-center', TITLE_BAR_MORPH, props.compact ? 'h-10 px-1 lg:pr-3.5 lg:@max-[35rem]/header:pr-1' : 'h-12 px-1 lg:pr-5 lg:@max-[29rem]/header:pr-1')}>
          {props.user ? <SignedInUser user={props.user} compact={props.compact} /> : <DirectConnection compact={props.compact} />}
        </span>
      }
      className="flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-3 p-4 text-[15px]"
    >
      <DiagnosticsBody {...props} />
      <Dialog.Close asChild>
        <Button variant="ghost" className="h-10 rounded-full bg-foreground/8 font-semibold hover:bg-foreground/12">
          Done
        </Button>
      </Dialog.Close>
    </GlassMorph>
  );
}
