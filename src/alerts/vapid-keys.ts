import { generateVAPIDKeys } from 'web-push';
import type { VapidKeys } from 'web-push';
import { createLogger } from '../cli/logger.ts';
import { getRawValue, insertRawValueIfAbsent } from '../store/settings.ts';
import { isBase64UrlOfBytes } from './base64url.ts';

export const VAPID_KEYS_KEY = 'WEB_PUSH_VAPID_KEYS';
export const PUBLIC_KEY_BYTES = 65;
const PRIVATE_KEY_BYTES = 32;

const logger = createLogger('vapid-keys');

export type VapidKeysResult = { ok: true; keys: VapidKeys } | { ok: false; error: string };

function parseKeys(raw: string): VapidKeys | undefined {
  try {
    const { publicKey, privateKey } = JSON.parse(raw) as Record<string, unknown>;
    if (!isBase64UrlOfBytes(publicKey, PUBLIC_KEY_BYTES) || !isBase64UrlOfBytes(privateKey, PRIVATE_KEY_BYTES)) return undefined;
    return { publicKey, privateKey };
  } catch {
    return undefined;
  }
}

function createIfAbsent(): string | undefined {
  try {
    insertRawValueIfAbsent(VAPID_KEYS_KEY, JSON.stringify(generateVAPIDKeys()));
  } catch (err) {
    logger.error({ error: err instanceof Error ? err.message : String(err) }, 'could not save new push keys');
    return undefined;
  }
  return getRawValue(VAPID_KEYS_KEY);
}

/**
 * The key pair this server signs push messages with, created on first use.
 * Every subscription is bound to it, so stored keys are never replaced, not
 * even unreadable ones: those are an error result instead.
 */
export function getVapidKeys(): VapidKeysResult {
  const raw = getRawValue(VAPID_KEYS_KEY) ?? createIfAbsent();
  if (raw === undefined) return { ok: false, error: 'the push keys could not be read' };
  const keys = parseKeys(raw);
  if (keys) return { ok: true, keys };
  logger.error('the stored push keys are not valid; keeping them, but push notifications cannot be sent');
  return { ok: false, error: 'the stored push keys are not valid' };
}
