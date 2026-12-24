import { useId } from 'react';
import type { PushStatus } from '@/lib/pushStatus';
import type { PushAlerts } from '@/lib/usePushAlerts';
import { FieldNote } from './FieldNote';
import { GlassSwitch } from './GlassSwitch';
import { SettingRow } from './SettingRow';

const TITLE = 'Alerts on this device';

type VisibleStatus = Exclude<PushStatus, 'hidden'>;

const OBSTACLES: Partial<Record<VisibleStatus, string>> = {
  insecure: 'Browsers only allow notifications over HTTPS. Open the app at its https:// address, for example through Tailscale Serve.',
  'needs-home-screen': 'On an iPhone or iPad, the app has to be on the Home Screen. Tap Share, then Add to Home Screen, and open it from there.',
  unsupported: "This browser can't show notifications. Try another browser, or use an ntfy URL instead.",
  denied: 'Notifications are blocked for this app. Allow them in the browser or device settings, then come back here.',
};

interface PushAlertsRowProps extends PushAlerts {
  status: VisibleStatus;
}

export function PushAlertsRow({ status, saveFailed, setEnabled }: PushAlertsRowProps) {
  const obstacle = OBSTACLES[status];
  const noteId = useId();

  function renderNote() {
    if (obstacle) return <FieldNote tone="caution" id={noteId}>{obstacle}</FieldNote>;
    if (saveFailed) return <FieldNote tone="error">Not saved, so the previous value is back.</FieldNote>;
    return undefined;
  }

  return (
    <SettingRow
      title={TITLE}
      description="A notification on this device when WhatsApp stops being moderated and when it is back. Turning it on sends a test."
      control={
        <div role="group" aria-label={TITLE} aria-describedby={obstacle ? noteId : undefined}>
          <GlassSwitch label={TITLE} checked={status === 'on'} disabled={obstacle !== undefined} onCheckedChange={setEnabled} />
        </div>
      }
      note={renderNote()}
    />
  );
}
