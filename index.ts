import { createLogger } from './src/cli/logger.ts';
import { installLibsignalLogFilter } from './src/cli/libsignal-log-filter.ts';
import { connectWhatsApp } from './src/whatsapp/connection.ts';
import type { CloseInfo } from './src/whatsapp/connection.ts';
import { getConnectionState, setConnectionState } from './src/whatsapp/connection-state.ts';
import { createDnsFailureWatchdog } from './src/whatsapp/dns-failure-watchdog.ts';
import { createDeliveryWatchdog } from './src/whatsapp/delivery-watchdog.ts';
import { trackReplayedMessages } from './src/whatsapp/replayed-messages.ts';
import { createOutageMonitor } from './src/alerts/outage-monitor.ts';
import { readHealthRecord, writeHealthRecord } from './src/alerts/health-record.ts';
import { createNotifier } from './src/alerts/notifier.ts';
import { sendTestNoticeOnUrlChange } from './src/alerts/test-notice.ts';
import { emitControlEvent, onControlEvent } from './src/store/events.ts';
import { createMessageBuffer } from './src/buffer/message-buffer.ts';
import { handleBurst, pendingBursts } from './src/pipeline/moderation-pipeline.ts';
import { handleCallEvent, pendingCallEvents } from './src/pipeline/call-pipeline.ts';
import { startUnblockScheduler } from './src/pipeline/unblock-scheduler.ts';
import { resolveDelivery } from './src/pipeline/delivery.ts';
import { extractIncomingMessage } from './src/pipeline/incoming-message.ts';
import { extractEditedMessage } from './src/pipeline/edited-message.ts';
import { ownThumbsDownTarget, undoWarning } from './src/pipeline/warning-reaction.ts';
import { extractOutgoingMessage, recordOutgoingMessage } from './src/pipeline/outgoing-message.ts';
import { createManualOverride } from './src/override/manual-override.ts';
import { createContactDirectory, canonicalContactId, canonicalMessageContactId } from './src/whatsapp/contact-directory.ts';
import { attachBlocklistSync } from './src/whatsapp/blocklist-sync.ts';
import { createProfilePhotos } from './src/whatsapp/profile-photos.ts';
import { createControlServer, getControlAppUrl } from './src/web/control-server.ts';
import { printWarningBanner, printSuccessBanner } from './src/cli/terminal-output.ts';
import { closeDb } from './src/store/db.ts';
import { ensureDefaultsSeeded, migrateShadowModeFromEnv, normalizeLegacyBoolSettings } from './src/store/settings.ts';
import {
  listMonitored,
  isMonitored,
  getMonitored,
  addMonitored,
  removeMonitored,
  setEscalationEnabled,
  setContext,
  setAbout,
  setCallNuisanceThreshold,
  setBlockBackoffMax,
} from './src/store/monitored-contacts.ts';
import { getAuditLogPage, getAuditLogStats } from './src/store/audit-log.ts';
import { entriesWithTrace, getClassifierTrace } from './src/store/classifier-traces.ts';
import { removeCorrection } from './src/store/corrections.ts';
import { createFeedback } from './src/override/feedback.ts';
import { viewFeedback } from './src/override/feedback-view.ts';
import { createRuleSuggestions } from './src/classifier/rule-suggestions.ts';
import { resolveUserNames } from './src/classifier/user-names.ts';
import { listMergedNumbers, personOf } from './src/store/contact-links.ts';
import { refileAfterMerge } from './src/store/contact-merge.ts';
import { createContactMerging } from './src/override/contact-merging.ts';
import { blockPerson, unblockPerson } from './src/whatsapp/person-block.ts';
import { countActiveBlocks } from './src/store/blocks.ts';
import { deleteForEveryone, deleteForMe, sendToSelf, sendWarning, block, unblock, rejectCall } from './src/whatsapp/actions.ts';
import type { WASocket } from '@whiskeysockets/baileys';
import type { IncomingMessage } from './src/types.ts';

const AUTH_DIR = './auth_info';
const QR_PNG_PATH = './auth_info/login-qr.png';
// No second number handy? Set TEST_ALLOW_SELF=1 — see README "Testing each layer in isolation".
const ALLOW_SELF = process.env.TEST_ALLOW_SELF === '1';
// The control app is always on — see README "Web control app". Port only,
// not whether to start it: unlike every moderation-tuning knob, this has to
// be known before the settings store even exists.
const DEFAULT_CONTROL_PORT = 4756;
const RAW_CONTROL_PORT = process.env.CONTROL_PORT;
const CONTROL_PORT = RAW_CONTROL_PORT ? Number(RAW_CONTROL_PORT) : DEFAULT_CONTROL_PORT;
// Optional: restricts the control app to one Tailscale identity, proxied via
// `tailscale serve` — see README. Left unset, the app binds every interface
// and skips the identity check instead of refusing to start. Trimmed and
// treated as unset when blank, so a set-but-empty value (an unresolved
// template variable, an unset CI secret that resolves to "") never lands in
// the no-auth/all-interfaces branch while looking configured.
const ALLOWED_TAILSCALE_LOGIN = process.env.ALLOWED_TAILSCALE_LOGIN?.trim() || undefined;

if (RAW_CONTROL_PORT && (!Number.isInteger(CONTROL_PORT) || CONTROL_PORT <= 0)) {
  console.error(`CONTROL_PORT must be a positive integer, got: ${RAW_CONTROL_PORT}`);
  process.exit(1);
}

if (!ALLOWED_TAILSCALE_LOGIN) {
  // Deliberately a plain, unmissable banner rather than a structured pino
  // log line: this app no longer refuses to start over a missing Tailscale
  // login (see control-server.ts), and the packaged compose.yml
  // ships with ALLOWED_TAILSCALE_LOGIN commented out — a JSON log line
  // alone is easy to scroll past in `docker compose logs`.
  printWarningBanner([
    '!! ALLOWED_TAILSCALE_LOGIN is not set.',
    '!! The control app is reachable, unauthenticated, by anyone on your local network.',
    '!! Set ALLOWED_TAILSCALE_LOGIN to restrict it to one Tailscale identity — see the README.',
  ]);
}

installLibsignalLogFilter();

const logger = createLogger('index');

let sock: WASocket | undefined;
let blocklistSync: ReturnType<typeof attachBlocklistSync> | undefined;

function currentSocket(): WASocket {
  if (!sock) throw new Error('WhatsApp socket is not connected');
  return sock;
}

// Unknown until the socket connects, sometime after createControlServer()
// itself starts listening — a closure over the outer `sock`, like
// currentSocket() above, rather than a value resolved once at startup.
function selfContactId(): string | null {
  return sock?.user ? canonicalContactId(sock.user) : null;
}

const syncBlockState = async (jid: string): Promise<void> => {
  await blocklistSync?.reconcileContact(jid);
};

const blockContact = (contactId: string) => blockPerson(contactId, (jid) => block(currentSocket(), jid));
const unblockContact = (contactId: string) => unblockPerson(contactId, (jid) => unblock(currentSocket(), jid));

// One buffer per chat, since that is where a warning has to go.
const buffer = createMessageBuffer<IncomingMessage>(async (chatId, messages) => {
  const contactId = personOf(chatId);
  try {
    const { strikeCount } = await handleBurst(
      { contactId, chatId, messages },
      {
        deleteForMe: (jid, key, timestamp) => deleteForMe(currentSocket(), jid, key, timestamp),
        sendWarning: (jid, text) => sendWarning(currentSocket(), jid, text),
        block: blockContact,
        syncBlock: syncBlockState,
        profileName: () => sock?.user?.name,
        isPaused: (jid) => manualOverride.isPaused(jid),
      },
    );
    logger.info({ contactId, strikeCount }, 'burst handled');
  } catch (err) {
    logger.error({ contactId, error: err instanceof Error ? err.message : String(err) }, 'handleBurst failed');
  }
  refileAfterMerge(chatId, contactId);
});

const manualOverride = createManualOverride({
  block: blockContact,
  unblock: unblockContact,
  syncBlock: syncBlockState,
});
const contactMerging = createContactMerging({
  block: blockContact,
  syncBlock: syncBlockState,
  isPaused: manualOverride.isPaused,
  pause: (contactId) => manualOverride.runCommand(contactId, 'pause'),
  resume: (contactId) => manualOverride.runCommand(contactId, 'resume'),
});
const contactDirectory = createContactDirectory();
const ruleSuggestions = createRuleSuggestions({ userNames: () => resolveUserNames(sock?.user?.name) });
const feedback = createFeedback({
  sendToSelf: (text) => sendToSelf(currentSocket(), text),
  deleteForEveryone: (jid, waMessageId) => deleteForEveryone(currentSocket(), jid, waMessageId),
  unblock: unblockContact,
  contactName: (jid) => contactDirectory.get(jid).name,
});
// A getter, not the socket itself — like currentSocket(), it must follow
// reconnects, and a lookup while disconnected fails open instead of throwing.
const profilePhotos = createProfilePhotos({ getSocket: () => sock });

function finishUndos(): void {
  feedback.retryPending().catch((err: unknown) => logger.error({ error: err instanceof Error ? err.message : String(err) }, 'finishing earlier undos failed'));
}

// A warning can only be withdrawn once its contact is unblocked, which can happen here, on a schedule or from the phone.
onControlEvent((topic) => {
  if (topic === 'roster' && getConnectionState().status === 'open') finishUndos();
});

const monitoredContacts = {
  list: listMonitored,
  isMonitored,
  get: getMonitored,
  add: addMonitored,
  remove: removeMonitored,
  setEscalationEnabled,
  setContext,
  setAbout,
  setCallNuisanceThreshold,
  setBlockBackoffMax,
};
const callActions = {
  rejectCall: (callId: string, callFrom: string) => rejectCall(currentSocket(), callId, callFrom),
  sendWarning: (jid: string, text: string) => sendWarning(currentSocket(), jid, text),
  block: blockContact,
  syncBlock: syncBlockState,
};

const DEFAULT_DNS_FAILURE_RESTART_MS = 120_000;
const DNS_FAILURE_RESTART_MS = Number(process.env.DNS_FAILURE_RESTART_MS) || DEFAULT_DNS_FAILURE_RESTART_MS;
const DNS_FAILURE_EXIT_CODE = 1;

const dnsFailureWatchdog = createDnsFailureWatchdog({
  maxFailingMs: DNS_FAILURE_RESTART_MS,
  onTripped: () => {
    logger.error({ afterMs: DNS_FAILURE_RESTART_MS }, 'name resolution has been failing continuously; exiting so the container restart policy re-copies the host resolver config');
    void shutdown('DNS_FAILURE', DNS_FAILURE_EXIT_CODE);
  },
});

const OUTAGE_CHECK_INTERVAL_MS = 30_000;
const deliveryWatchdog = createDeliveryWatchdog();

let outageCheck: NodeJS.Timeout | undefined;
let unblockScheduler: ReturnType<typeof startUnblockScheduler> | undefined;
let controlServer: ReturnType<typeof createControlServer> | undefined;

async function start() {
  // Order matters: the SHADOW_MODE carry-over must run before
  // ensureDefaultsSeeded() seeds that same key's hardcoded default — see
  // migrateShadowModeFromEnv's doc comment.
  migrateShadowModeFromEnv();
  // Must run before anything else touches a moderation-tuning setting, so
  // every read downstream sees a real value instead of racing an empty table.
  ensureDefaultsSeeded();
  normalizeLegacyBoolSettings();

  const outageMonitor = createOutageMonitor({
    getConnectionState,
    getStalledSince: deliveryWatchdog.stalledSince,
    record: { read: readHealthRecord, write: writeHealthRecord },
    notify: createNotifier().notify,
    onChange: () => emitControlEvent('whatsapp'),
  });
  outageCheck = setInterval(() => void outageMonitor.check(), OUTAGE_CHECK_INTERVAL_MS);
  sendTestNoticeOnUrlChange();

  controlServer = createControlServer({
    manualOverride,
    contactDirectory,
    profilePhotos,
    monitoredContacts,
    merging: { ...contactMerging, personOf, listMerged: listMergedNumbers },
    auditLog: { getPage: getAuditLogPage, getStats: getAuditLogStats },
    feedback: { view: viewFeedback, give: feedback.give, remove: removeCorrection },
    ruleSuggestions,
    traces: { withTrace: entriesWithTrace, get: getClassifierTrace },
    blocks: { countActive: countActiveBlocks },
    allowedLogin: ALLOWED_TAILSCALE_LOGIN,
    getSelfId: selfContactId,
    getConnectionState: () => ({ ...getConnectionState(), outage: outageMonitor.getOutage() }),
    allowSelf: ALLOW_SELF,
  });
  await controlServer.listen(CONTROL_PORT);

  await connectWhatsApp({
    authDir: AUTH_DIR,
    qrPngPath: QR_PNG_PATH,
    onSocket: (s: WASocket) => {
      sock = s;
      contactDirectory.attach(s);
      deliveryWatchdog.attach(s);
      blocklistSync = attachBlocklistSync(s);
      const replayedAt = trackReplayedMessages(s);
      s.ev.on('messages.upsert', ({ messages, type }) => {
        let missedCount = 0;
        let staleCount = 0;
        for (const msg of messages) {
          // Reconciled the same way the directory is (@lid vs. phone-number
          // JID) — otherwise a contact added to the roster under one form
          // never matches a message addressed by the other, and gets
          // silently dropped here before classification ever runs.
          const chatId = canonicalMessageContactId(msg.key);
          const contactId = chatId && personOf(chatId);
          if (!contactId || !isMonitored(contactId) || manualOverride.isPaused(contactId)) continue;

          const delivery = resolveDelivery(type, replayedAt(msg.key.id));
          if (delivery === 'stale') staleCount += 1;

          const incoming = extractIncomingMessage(msg, ALLOW_SELF, delivery);
          if (incoming) {
            if (incoming.missed) missedCount += 1;
            buffer.push(chatId, incoming);
            continue;
          }

          const outgoing = extractOutgoingMessage(msg, delivery);
          if (outgoing) recordOutgoingMessage(contactId, outgoing, chatId);
        }
        if (missedCount > 0 || staleCount > 0) {
          logger.info({ queued: missedCount, tooOld: staleCount }, 'received messages sent while WhatsApp was disconnected');
        }
      });
      // An edit is a fresh message as far as moderation goes: a benign message can be edited into a harmful one after it already passed.
      s.ev.on('messages.update', (updates) => {
        for (const update of updates) {
          const edited = extractEditedMessage(update, ALLOW_SELF);
          if (!edited) continue;

          const chatId = canonicalMessageContactId(update.key);
          const contactId = chatId && personOf(chatId);
          if (!contactId || !isMonitored(contactId) || manualOverride.isPaused(contactId)) continue;

          logger.info({ contactId }, 'message edited; queued for reclassification');
          buffer.push(chatId, edited);
        }
      });
      s.ev.on('messages.reaction', (reactions) => {
        for (const event of reactions) {
          const warningId = ownThumbsDownTarget(event);
          if (!warningId) continue;
          undoWarning(warningId, feedback.give).catch((err: unknown) =>
            logger.error({ error: err instanceof Error ? err.message : String(err) }, 'undoing a warning after a thumbs-down failed'),
          );
        }
      });
      s.ev.on('call', (calls) => {
        // Group calls aren't something this app's 1:1 roster/strike model covers — skipped rather than mis-attributed to a group JID.
        for (const call of calls) {
          if (call.isGroup) continue;
          const chatId = canonicalContactId({ id: call.chatId, phoneNumber: call.callerPn });
          const contactId = personOf(chatId);
          if (!contactId || !isMonitored(contactId) || manualOverride.isPaused(contactId)) continue;

          handleCallEvent({ contactId, chatId, call }, callActions)
            .catch((err) => logger.error({ contactId, error: err instanceof Error ? err.message : String(err) }, 'handleCallEvent failed'))
            .finally(() => refileAfterMerge(chatId, contactId));
        }
      });
    },
    onOpen: () => {
      dnsFailureWatchdog.recordOpen();
      setConnectionState('open');
      logger.info({ monitored: listMonitored().length, allowSelf: ALLOW_SELF }, 'connected; moderating monitored contacts');
      printSuccessBanner([
        'Connected — moderation is live for the monitored roster.',
        `Open ${getControlAppUrl(CONTROL_PORT, ALLOWED_TAILSCALE_LOGIN)} to add a contact.`,
        'This terminal is now just showing live logs — press Ctrl+C anytime, the app keeps running in the background.',
      ]);
      // Only start once — its unblock(jid) closure always reads the current outer `sock`, so it survives reconnects on its own.
      unblockScheduler ??= startUnblockScheduler({ unblock: unblockContact });
      finishUndos();
      blocklistSync?.reconcile().catch((err: unknown) => logger.error({ error: err instanceof Error ? err.message : String(err) }, 'blocklist reconcile failed'));
    },
    onReconnectFailed: () => setConnectionState('offline'),
    onQr: () => setConnectionState('awaiting-link'),
    onClose: ({ statusCode, shouldReconnect, linked, reason, errorCode }: CloseInfo) => {
      // An unlinked session just times out its QR and reopens; calling that "reconnecting" would hide that a scan is what it's waiting for.
      const status = !shouldReconnect ? 'logged-out' : linked ? 'reconnecting' : 'awaiting-link';
      setConnectionState(status, statusCode ?? null);
      logger.warn({ statusCode, shouldReconnect, linked, reason }, 'connection closed');
      dnsFailureWatchdog.recordClose(errorCode);
    },
  });
}

async function shutdown(signal: string, exitCode = 0): Promise<void> {
  logger.info({ signal }, 'shutting down');
  clearInterval(outageCheck);
  await controlServer?.close();
  ruleSuggestions.discard();
  await unblockScheduler?.stop();
  await buffer.flushAll();
  await Promise.allSettled([...pendingBursts(), ...pendingCallEvents(), ...feedback.pendingUndos()]);
  closeDb();
  process.exit(exitCode);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

start().catch((err: unknown) => {
  logger.error({ error: err instanceof Error ? err.message : String(err) }, 'fatal error starting connection');
  process.exit(1);
});
