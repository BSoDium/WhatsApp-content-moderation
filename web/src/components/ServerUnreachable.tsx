import { useState, type ReactNode } from 'react';
import { ServerOff, WifiOff } from 'lucide-react';
import { GlassActionPill } from '@/components/GlassActionPill';
import { PillButton } from '@/components/PillButton';
import { TailscaleLogo } from '@/components/TailscaleLogo';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import type { UnreachableReason } from '@/lib/serverReachability';
import { tailscaleAppUrl } from '@/lib/tailscaleApp';

// A refused connection fails within a frame, and a label that flashes reads as a glitch.
const MIN_CHECKING_MS = 700;

interface ServerUnreachableProps {
  reason: UnreachableReason;
  // The page was opened at its Tailscale address, so a missing route most likely means that Tailscale is off.
  onTailnet: boolean;
  onRetry: () => Promise<void>;
  userAgent?: string;
}

interface Explanation {
  icon: ReactNode;
  title: string;
  description: string;
}

function explain(reason: UnreachableReason, onTailnet: boolean): Explanation {
  if (reason === 'device-offline') {
    return { icon: <WifiOff />, title: "You're offline", description: 'This device has no network connection. Moderation runs on your server, not here.' };
  }
  if (reason === 'server-down') {
    return { icon: <ServerOff />, title: "The app isn't running", description: 'The server can be reached, but the moderation app on it is not answering. It may be restarting.' };
  }
  if (onTailnet) {
    return { icon: <TailscaleLogo />, title: 'Is Tailscale on?', description: "This device can't reach your server, most likely because Tailscale is turned off here." };
  }
  return { icon: <ServerOff />, title: "Can't reach the server", description: 'Check that this device is on the same network as your server, and that the server is on.' };
}

export function ServerUnreachable({ reason, onTailnet, onRetry, userAgent = navigator.userAgent }: ServerUnreachableProps) {
  const [checking, setChecking] = useState(false);
  const { icon, title, description } = explain(reason, onTailnet);
  const tailscaleUrl = reason === 'no-route' && onTailnet ? tailscaleAppUrl(userAgent) : null;
  const retryLabel = checking ? 'Checking…' : 'Try again';

  async function handleRetry() {
    setChecking(true);
    await Promise.all([onRetry(), new Promise((resolve) => setTimeout(resolve, MIN_CHECKING_MS))]);
    setChecking(false);
  }

  return (
    <Empty className="h-full gap-6">
      <EmptyHeader role="alert">
        <EmptyMedia className="mb-4 size-20 rounded-[1.375rem] bg-group text-muted-foreground [&_svg]:size-9">{icon}</EmptyMedia>
        <EmptyTitle className="text-2xl font-semibold">{title}</EmptyTitle>
        <EmptyDescription className="text-base">{description}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="gap-4">
        {tailscaleUrl ? (
          <>
            <GlassActionPill className="h-11 min-w-44" onClick={() => window.location.assign(tailscaleUrl)}>
              Open Tailscale
            </GlassActionPill>
            <PillButton className="h-11 min-w-44" disabled={checking} onClick={handleRetry}>
              {retryLabel}
            </PillButton>
          </>
        ) : (
          <GlassActionPill className="h-11 min-w-36" disabled={checking} onClick={handleRetry}>
            {retryLabel}
          </GlassActionPill>
        )}
        <p className="text-xs text-muted-foreground">This page reconnects by itself once it can.</p>
      </EmptyContent>
    </Empty>
  );
}
