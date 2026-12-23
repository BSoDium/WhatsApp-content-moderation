import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import type { OutageKind, WhatsAppOutage } from '@/lib/types';

interface WhatsAppOutageBannerProps {
  outage: WhatsAppOutage;
}

const MESSAGES: Record<OutageKind, { title: string; action: string }> = {
  disconnected: { title: 'WhatsApp is disconnected', action: "If this lasts, check the server's internet connection, then restart the app." },
  'logged-out': { title: 'WhatsApp was logged out', action: 'It will not reconnect by itself: link the device again from the server.' },
  'not-linked': { title: 'WhatsApp needs linking', action: 'Scan the QR code in the server logs with your phone.' },
  stalled: { title: 'WhatsApp stopped delivering messages', action: 'The connection looks open, but messages are not getting through. Restart the app.' },
};

function formatSince(since: number): string {
  const date = new Date(since);
  const isToday = date.toDateString() === new Date().toDateString();
  return date.toLocaleString(undefined, isToday ? { timeStyle: 'short' } : { dateStyle: 'medium', timeStyle: 'short' });
}

// Not dismissible: nothing is moderated for as long as it shows.
export function WhatsAppOutageBanner({ outage }: WhatsAppOutageBannerProps) {
  const { title, action } = MESSAGES[outage.kind];
  return (
    <Alert variant="destructive">
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        No messages have been moderated since {formatSince(outage.since)}. {action}
      </AlertDescription>
    </Alert>
  );
}
