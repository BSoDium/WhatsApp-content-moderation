import { useCallback, useEffect, useState } from 'react';
import { requestNotificationPermission } from './notificationPermission';
import { disablePush, enablePush, pushSyncSettled, readPushStatus } from './pushAlerts';
import type { PushStatus } from './pushStatus';
import { trackSave } from './saveFeedback';
import { useSaveFailure } from './useSaveFeedback';

const PUSH_SAVE_KEY = 'push-alerts';

export interface PushAlerts {
  status: PushStatus;
  saveFailed: boolean;
  setEnabled: (enabled: boolean) => Promise<void>;
}

export function usePushAlerts(): PushAlerts {
  const [status, setStatus] = useState<PushStatus>('hidden');
  const saveFailed = useSaveFailure(PUSH_SAVE_KEY) !== undefined;

  const refresh = useCallback(async function refresh() {
    try {
      setStatus(await readPushStatus());
    } catch (error: unknown) {
      console.warn('Could not read the push subscription', error);
    }
  }, []);

  useEffect(() => {
    refresh();
    pushSyncSettled().then(refresh);
    // Permission is changed in the browser's own settings, so it is read again on the way back.
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [refresh]);

  const setEnabled = useCallback(
    async function setEnabled(enabled: boolean) {
      if (enabled && (await requestNotificationPermission()) !== 'granted') {
        await refresh();
        return;
      }
      await trackSave({
        key: PUSH_SAVE_KEY,
        failureMessage: `Couldn't turn ${enabled ? 'on' : 'off'} alerts on this device`,
        run: async () => {
          try {
            await (enabled ? enablePush() : disablePush());
          } finally {
            await refresh();
          }
        },
      });
    },
    [refresh],
  );

  return { status, saveFailed, setEnabled };
}
