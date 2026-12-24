import { makeWASocket, DisconnectReason, fetchLatestWaWebVersion } from '@whiskeysockets/baileys';
import { Boom } from '@hapi/boom';
import qrcode from 'qrcode-terminal';
import QRCode from 'qrcode';
import pino from 'pino';
import { colors } from '../cli/terminal-output.ts';
import { createLogger } from '../cli/logger.ts';
import { useDurableAuthState } from './auth-state.ts';
import type { WASocket } from '@whiskeysockets/baileys';

const VERSION_FETCH_TIMEOUT_MS = 10_000;
const logger = createLogger('whatsapp');

export interface CloseInfo {
  statusCode: number | undefined;
  shouldReconnect: boolean;
  linked: boolean;
  reason: string | undefined;
  errorCode: string | undefined;
}

interface ConnectionOptions {
  authDir?: string;
  qrPngPath?: string;
  onSocket?: (sock: WASocket) => void;
  onOpen?: (sock: WASocket) => void;
  onQr?: () => void;
  onClose?: (info: CloseInfo) => void;
  onReconnectFailed?: () => void;
}

/**
 * Opens a Baileys socket against `authDir`'s linked-device session and
 * transparently re-opens it on an unexpected close (never on a logout).
 * Shared by every entrypoint that talks to WhatsApp directly, so
 * auth-state loading, credential persistence, QR display/save, and the
 * reconnect-unless-logged-out decision live in one place instead of four.
 *
 * `onSocket` fires synchronously right after the socket is created —
 * before any `connection.update` event — so callers can bind listeners
 * (e.g. `messages.upsert`) before WhatsApp starts delivering/replaying
 * events, the same way each caller already did inline.
 *
 * @param {{
 *   authDir?: string,
 *   qrPngPath?: string,
 *   onSocket?: (sock: object) => void,
 *   onOpen?: (sock: object) => void,
 *   onQr?: () => void,
 *   onClose?: (info: CloseInfo) => void,
 * }} [options]
 * @returns {Promise<object>} the Baileys socket
 */
export async function connectWhatsApp({ authDir = './auth_info', qrPngPath, onSocket, onOpen, onQr, onClose, onReconnectFailed }: ConnectionOptions = {}): Promise<WASocket> {
  const { state, saveCreds } = await useDurableAuthState(authDir);

  // Requests the phone's *complete* chat history at link time (not just a
  // recent window), so contact-directory.js's one-time messaging-history.set
  // sync seeds every contact ever messaged, not a trimmed recent subset —
  // see docs/decisions.md's contact-directory persistence note. Only takes
  // effect on a fresh link (QR scan); a reconnect using an existing
  // auth_info/ session never re-requests history at all, full or not.
  // A bare `pino`, not `createLogger` (src/cli/logger.ts) — this only
  // suppresses Baileys' own noisy internal logger, so it stays silent
  // rather than going through the pretty-print pipeline. Raising this above
  // 'silent' to debug Baileys itself would print raw JSON until it's moved
  // over to createLogger too.
  // WhatsApp rejects the version bundled with Baileys (405) once it ages; on a failed fetch this returns that bundled one.
  const { version, isLatest, error } = await fetchLatestWaWebVersion({ signal: AbortSignal.timeout(VERSION_FETCH_TIMEOUT_MS) });
  if (!isLatest) {
    const reason = (error as { message?: string } | undefined)?.message;
    logger.warn({ version, reason }, 'could not fetch the current WhatsApp Web version; using the bundled one');
  }

  const sock = makeWASocket({ version, auth: state, logger: pino({ level: 'silent' }), printQRInTerminal: false, syncFullHistory: true });

  sock.ev.on('creds.update', saveCreds);
  onSocket?.(sock);

  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      onQr?.();
      console.log(`\n${colors.bold('Scan this QR code with WhatsApp on your phone (Linked Devices):')}\n`);
      qrcode.generate(qr, { small: true });
      if (qrPngPath) {
        QRCode.toFile(qrPngPath, qr, { width: 400 })
          .then(() => console.log(colors.cyan(`[qr] also saved to ${qrPngPath}`)))
          .catch((err: unknown) => console.error('[qr] failed to save PNG:', err instanceof Error ? err.message : err));
      }
    }

    if (connection === 'close') {
      const closeError = new Boom(lastDisconnect?.error);
      const statusCode = closeError.output.statusCode;
      const errorCode = typeof closeError.data?.code === 'string' ? closeError.data.code : undefined;
      const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
      onClose?.({ statusCode, shouldReconnect, linked: Boolean(state.creds.me), reason: lastDisconnect?.error?.message, errorCode });
      if (shouldReconnect) {
        connectWhatsApp({ authDir, qrPngPath, onSocket, onOpen, onQr, onClose, onReconnectFailed }).catch((err: unknown) => {
          console.error('Reconnect failed:', err instanceof Error ? err.message : err);
          onReconnectFailed?.();
        });
      }
    } else if (connection === 'open') {
      onOpen?.(sock);
    }
  });

  return sock;
}
