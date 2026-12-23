import { getRawSetting } from '../store/settings.ts';

const SEND_TIMEOUT_MS = 10_000;

export const ALERT_URL_KEY = 'ALERT_NTFY_URL';

export interface AlertNotice {
  title: string;
  body: string;
  urgent: boolean;
}

export type SendResult = { ok: true } | { ok: false; error: string };

/**
 * Publishes a notice to the ntfy topic in the settings; a blank URL counts as
 * success, since there is nowhere to send it. Never throws. The URL is left
 * out of errors because anyone who knows a topic can read it.
 */
export async function sendAlert({ title, body, urgent }: AlertNotice): Promise<SendResult> {
  const url = getRawSetting(ALERT_URL_KEY).trim();
  if (!url) return { ok: true };
  if (!URL.canParse(url)) return { ok: false, error: 'the notification URL is not a valid URL' };
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { Title: title, Priority: urgent ? 'urgent' : 'default', Tags: urgent ? 'warning' : 'white_check_mark' },
      body,
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    await res.body?.cancel();
    return res.ok ? { ok: true } : { ok: false, error: `the notification server answered ${res.status}` };
  } catch (err) {
    const cause = err instanceof Error && err.cause instanceof Error && 'code' in err.cause ? String(err.cause.code) : undefined;
    return { ok: false, error: cause ?? (err instanceof Error ? err.name : 'request failed') };
  }
}
