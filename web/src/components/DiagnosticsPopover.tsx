import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { GlassPopover, GlassPopoverClose, GlassPopoverContent, GlassPopoverDescription, GlassPopoverTitle, GlassPopoverTrigger } from '@/components/liquid-glass/glass-popover';
import { DirectAccessWarning } from '@/components/DirectAccessWarning';
import { DirectConnection } from '@/components/DirectConnection';
import { GlassPill } from '@/components/GlassPill';
import { SignedInUser } from '@/components/SignedInUser';
import { TailscaleLogo } from '@/components/TailscaleLogo';
import { formatElapsed } from '@/lib/duration';
import type { ServerStatus, SignedInUser as SignedInUserData, WhatsAppStatus } from '@/lib/types';
import { useMediaQuery } from '@/lib/useMediaQuery';
import { useNow } from '@/lib/useNow';
import { useServerStatus } from '@/lib/useServerStatus';

const CLOCK_TICK_MS = 1000;
const DESKTOP_QUERY = '(min-width: 1024px)';

interface DiagnosticsPopoverProps {
  // null = connected directly, with no Tailscale identity to show.
  user: SignedInUserData | null;
  lastRefreshedAt: number | null;
  streamLive: boolean;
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
              <GlassPopoverTitle className="truncate">{user.name}</GlassPopoverTitle>
              <GlassPopoverDescription className="mt-0! truncate">{user.login}</GlassPopoverDescription>
            </div>
          </div>
        </div>
      ) : (
        <DirectAccessWarning />
      )}
      <Separator />
      <dl className="flex flex-col gap-2 text-sm">
        {user?.tailnet && (
          <Row label="Tailnet">
            <span className="truncate font-mono text-xs">{user.tailnet}</span>
          </Row>
        )}
        {status && <WhatsAppRow status={status.whatsapp} now={now} />}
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
      </dl>
      {failed && <p className="text-xs text-destructive">Couldn't reach the server for a status update.</p>}
    </>
  );
}

export function DiagnosticsPopover(props: DiagnosticsPopoverProps) {
  const isDesktop = useMediaQuery(DESKTOP_QUERY);

  return (
    <GlassPopover>
      {/* The trigger can't take the pill's optics, so its own glass is hidden and the pill supplies it, leaving as the popover grows out of it. The kit also brightens the label and the content on a press, which burns out photos and grey text: the two --glass-*lit overrides turn that off. */}
      <GlassPill className="max-w-full min-w-0 transition-[opacity,scale] duration-200 ease-out has-[[aria-expanded=true]]:opacity-0 motion-safe:hover:scale-103 motion-safe:active:scale-98">
        <GlassPopoverTrigger
          className="max-w-full min-w-0 shrink! scale-100! border-transparent! bg-transparent! px-1! lg:pr-5! lg:@max-[29rem]/header:pr-1! [&>canvas]:hidden [&>span]:min-w-0 [&>span]:[--glass-lit:brightness(1)]"
          aria-label={props.user ? `${props.user.name} — session and diagnostics` : 'Direct connection, not access-restricted — session and diagnostics'}
        >
          {props.user ? <SignedInUser user={props.user} /> : <DirectConnection />}
        </GlassPopoverTrigger>
      </GlassPill>
      <GlassPopoverContent over="edge" align={isDesktop ? 'start' : 'end'} className="w-80 [&>[data-glass-list]]:[--glass-list-lit:brightness(1)]!">
        <DiagnosticsBody {...props} />
        <GlassPopoverClose>Done</GlassPopoverClose>
      </GlassPopoverContent>
    </GlassPopover>
  );
}
