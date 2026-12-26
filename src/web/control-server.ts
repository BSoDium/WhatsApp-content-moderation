import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { networkInterfaces } from 'node:os';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, extname, resolve } from 'node:path';
import { createLogger } from '../cli/logger.ts';
import { printSuccessBanner } from '../cli/terminal-output.ts';
import { verifyTailscaleIdentity } from './tailscale-auth.ts';
import { readTailscaleIdentity } from './tailscale-identity.ts';
import { readValidatedJsonBody, requireJsonContentType, sendJson } from './http-json.ts';
import { handlePushRoute } from './push-routes.ts';
import type { sendWebPush } from '../alerts/web-push.ts';
import { APP_VERSION } from '../version.ts';
import type { ConnectionState } from '../whatsapp/connection-state.ts';
import type { Outage } from '../alerts/outage-monitor.ts';
import { onControlEvent } from '../store/events.ts';
import { NON_INDIVIDUAL_JID_SUFFIXES } from '../whatsapp/contact-directory.ts';
import { chatOf } from '../store/audit-log.ts';
import type { createContactMerging } from '../override/contact-merging.ts';
import type { createManualOverride } from '../override/manual-override.ts';
import type { createContactDirectory } from '../whatsapp/contact-directory.ts';
import type { createProfilePhotos } from '../whatsapp/profile-photos.ts';
import type { listMonitored, getMonitored } from '../store/monitored-contacts.ts';
import type { AuditLogPageFilter, AuditLogStats } from '../store/audit-log.ts';
import { MAX_ABOUT_LENGTH, MAX_CONTEXT_LENGTH, MAX_POLICY_LENGTH } from '../store/rule-limits.ts';
import type { CorrectionResult, RemovalResult } from '../store/corrections.ts';
import type { FeedbackView } from '../override/feedback-view.ts';
import type { AuditLogRecord, ClassifierExchange, CorrectionKind } from '../types.ts';
import { getPolicyText, setPolicyText } from '../classifier/policy.ts';
import { getNumberSetting, listSettings, setModelChain, setSetting } from '../store/settings.ts';
import { listInstalledModels } from '../classifier/installed-models.ts';
import { apiHost } from '../classifier/llm-client.ts';
import type { LlmProvider } from '../classifier/llm-client.ts';
import { GLOBAL_SCOPE } from '../classifier/rule-suggestion.ts';
import type { RuleSuggestions } from '../classifier/rule-suggestions.ts';

interface ControlServerDependencies {
  manualOverride: ReturnType<typeof createManualOverride>;
  contactDirectory: ReturnType<typeof createContactDirectory>;
  profilePhotos: ReturnType<typeof createProfilePhotos>;
  monitoredContacts: {
    list: typeof listMonitored;
    isMonitored: (contactId: string) => boolean;
    get: typeof getMonitored;
    add: (contactId: string) => void;
    remove: (contactId: string) => boolean;
    setEscalationEnabled: (contactId: string, enabled: boolean) => boolean;
    setContext: (contactId: string, context: string | null) => boolean;
    setAbout: (contactId: string, about: string | null) => boolean;
    setCallNuisanceThreshold: (contactId: string, threshold: number | null) => boolean;
    setBlockBackoffMax: (contactId: string, maxMs: number | null) => boolean;
  };
  merging: ReturnType<typeof createContactMerging> & {
    personOf: (contactId: string) => string;
    listMerged: () => Map<string, string[]>;
  };
  auditLog: {
    getPage: (filter: AuditLogPageFilter) => AuditLogRecord[];
    getStats: () => AuditLogStats;
  };
  feedback: {
    view: (entries: AuditLogRecord[]) => Map<number, FeedbackView>;
    give: (auditLogId: number, kind: CorrectionKind, note?: string) => Promise<CorrectionResult>;
    remove: (auditLogId: number) => RemovalResult;
  };
  ruleSuggestions: RuleSuggestions;
  traces: {
    withTrace: (auditLogIds: number[]) => ReadonlySet<number>;
    get: (auditLogId: number) => ClassifierExchange[] | null;
  };
  blocks: {
    countActive: () => number;
  };
  // Unset means the control app is open to anyone who can reach the host —
  // see createControlServer's doc comment for the bind-address/auth
  // tradeoff this makes.
  allowedLogin: string | undefined;
  // The account's own contact_id (canonicalized the same way the directory
  // is), and whether TEST_ALLOW_SELF is enabled — together these let the
  // control app show the self contact as non-moderatable rather than a
  // switch that silently does nothing (or, outside shadow mode, moderates
  // the operator's own messages). A function, not a plain string: it's
  // unknown until the WhatsApp socket connects, sometime after this server
  // itself starts listening.
  getSelfId: () => string | null;
  getConnectionState: () => ConnectionState & { outage: Outage | null };
  allowSelf: boolean;
  listModels?: typeof listInstalledModels;
  sendPush?: typeof sendWebPush;
}

const logger = createLogger('control-server');

const STARTED_AT = Date.now();
const INTERNAL_ERROR = 500;
const CONFLICT = 409;
const BAD_GATEWAY = 502;
const MODEL_PROVIDERS = new Map<string, LlmProvider>([
  ['ollama', 'ollama'],
  ['llm', 'openai'],
]);
// The latest time a JavaScript Date can hold.
const MAX_DATE_MS = 8.64e15;

const __dirname = dirname(fileURLToPath(import.meta.url));
const DIST_DIR = resolve(__dirname, '../../web/dist');

// Must stay loopback-only whenever ALLOWED_TAILSCALE_LOGIN is set — see
// createControlServer's doc comment. Also used as the dummy base for
// parsing a request's relative URL, regardless of the real bind address.
const LOOPBACK_HOST = '127.0.0.1';
// Bound when no allow-listed login is configured, so the control app is
// reachable from other devices on the local network without Tailscale —
// see createControlServer's doc comment.
const ALL_INTERFACES_HOST = '0.0.0.0';

// Interface name prefixes that are virtual/tunnel adapters rather than a
// real LAN NIC (Docker bridges, VPN tunnels, Tailscale) — skipped on a
// first pass below so a host that also runs other bridged containers or a
// VPN doesn't get one of these picked over the operator's actual LAN
// interface, ahead of it in enumeration order purely by chance.
const VIRTUAL_INTERFACE_PREFIXES = ['docker', 'br-', 'veth', 'tun', 'tap', 'utun', 'wg', 'tailscale', 'zt'];

function isVirtualInterfaceName(name: string): boolean {
  return VIRTUAL_INTERFACE_PREFIXES.some((prefix) => name.startsWith(prefix));
}

// Best-effort first non-internal IPv4 address, preferring a real LAN NIC
// over a virtual/tunnel adapter (see above) but falling back to one rather
// than reporting no address at all. Reliable under `network_mode: host`
// (see compose.yml) — under a container's own isolated network
// namespace this would report a private container-only address the
// operator could never actually reach, but host networking makes it
// report the host's real interfaces instead.
function firstLanAddress(): string | undefined {
  const interfaces = Object.entries(networkInterfaces());
  for (const preferRealNic of [true, false]) {
    for (const [name, addresses] of interfaces) {
      if (preferRealNic && isVirtualInterfaceName(name)) continue;
      for (const address of addresses ?? []) {
        if (address.family === 'IPv4' && !address.internal) return address.address;
      }
    }
  }
  return undefined;
}

/**
 * The URL a human should be told to open for the control app. Neither bind
 * address (`0.0.0.0`/`127.0.0.1`) is something an operator can type into a
 * browser and reach, so this substitutes the host's real LAN address when
 * the server is open to the network, or loopback when `allowedLogin`
 * restricts it to Tailscale Serve (see LOOPBACK_HOST above).
 */
export function getControlAppUrl(port: number, allowedLogin: string | undefined): string {
  const host = allowedLogin ? LOOPBACK_HOST : (firstLanAddress() ?? LOOPBACK_HOST);
  return `http://${host}:${port}`;
}

const DEFAULT_AUDIT_LOG_LIMIT = 50;
const MAX_AUDIT_LOG_LIMIT = 200;
// Keeps an SSE connection from being silently killed by an idle-connection
// timeout on the Tailscale Serve proxy in front of this server, well under
// any reasonable such timeout.
const SSE_HEARTBEAT_MS = 25_000;
// Short relative to profile-photos.ts's refresh window: the photo URL's
// `?v=` already busts this on every server-side refresh, so this only
// bounds how long a photo changed without one can linger in the browser.
const PHOTO_BROWSER_CACHE_SECONDS = 3600;

type OverrideCommand = Parameters<ReturnType<typeof createManualOverride>['runCommand']>[1];
const COMMAND_ROUTES: ReadonlySet<OverrideCommand> = new Set(['pause', 'resume', 'unblock', 'reset-strikes']);

const STATE_CLEARING_COMMANDS = new Set<OverrideCommand>(['unblock', 'reset-strikes']);

function isOverrideCommand(action: string): action is OverrideCommand {
  return COMMAND_ROUTES.has(action as OverrideCommand);
}

const ASSET_CONTENT_TYPES: Record<string, string> = {
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
};

// Served without an identity check: none of it says anything about the operator or their contacts, and a browser may fetch some of it outside the page's own session.
const PUBLIC_FILES = new Set(['/favicon.svg', '/manifest.webmanifest', '/manifest-mac.webmanifest', '/sw.js']);
const PUBLIC_DIRECTORIES = ['/assets/', '/icons/'];

function isPublicFile(pathname: string): boolean {
  return PUBLIC_FILES.has(pathname) || PUBLIC_DIRECTORIES.some((directory) => pathname.startsWith(directory));
}

// Read per-request, not cached at startup — see docs/decisions.md's "Control page styling". A single try/catch (not existsSync+readFileSync) avoids racing a concurrent `vite build --watch`.
function serveDistFile(res: ServerResponse, pathname: string): boolean {
  const filePath = resolve(DIST_DIR, `.${pathname}`);
  if (!filePath.startsWith(DIST_DIR + '/') && filePath !== DIST_DIR) return false;
  let body: Buffer;
  try {
    body = readFileSync(filePath);
  } catch (err) {
    if (err instanceof Error && 'code' in err && err.code === 'ENOENT') return false;
    throw err;
  }
  res.writeHead(200, { 'Content-Type': ASSET_CONTENT_TYPES[extname(filePath)] ?? 'application/octet-stream' });
  res.end(body);
  return true;
}

// Only the image bytes and a content type WhatsApp's CDN response was
// already checked against (photo-download.ts) — never its URL or headers.
function sendPhoto(res: ServerResponse, { body, contentType }: { body: Buffer; contentType: string }): void {
  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': body.length,
    'Cache-Control': `private, max-age=${PHOTO_BROWSER_CACHE_SECONDS}`,
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

// e.g. '/api/roster/15551234567%40s.whatsapp.net/pause' -> ['roster', '15551234567@s.whatsapp.net', 'pause'].
// Returns null for a non-/api/ path, or undefined for a malformed percent-encoded segment.
function apiSegments(pathname: string): string[] | null | undefined {
  const parts = pathname.split('/').filter(Boolean);
  if (parts[0] !== 'api') return null;
  try {
    return parts.slice(1).map(decodeURIComponent);
  } catch {
    return undefined;
  }
}

function isIndividualJid(contactId: string): boolean {
  return !NON_INDIVIDUAL_JID_SUFFIXES.some((suffix) => contactId.endsWith(suffix));
}

function isUnblockTime(value: unknown): value is number | null {
  return value === null || (typeof value === 'number' && Number.isInteger(value) && value > Date.now() && value <= MAX_DATE_MS);
}

function rosterEntry(
  {
    contactId,
    escalationEnabled,
    context,
    about,
    callNuisanceThreshold,
    blockBackoffMaxMs,
  }: { contactId: string; escalationEnabled: boolean; context: string | null; about: string | null; callNuisanceThreshold: number | null; blockBackoffMaxMs: number | null },
  { contactDirectory, manualOverride }: Pick<ControlServerDependencies, 'contactDirectory' | 'manualOverride'>,
) {
  const { callNuisance, ...status } = manualOverride.getStatus(contactId);
  return {
    id: contactId,
    name: contactDirectory.get(contactId).name,
    escalationEnabled,
    context,
    about,
    ...status,
    callNuisance: { ...callNuisance, thresholdOverride: callNuisanceThreshold },
    blockBackoff: {
      maxDurationMs: blockBackoffMaxMs ?? getNumberSetting('BLOCK_BACKOFF_MAX_MS'),
      maxDurationOverrideMs: blockBackoffMaxMs,
    },
  };
}

const MAX_FEEDBACK_NOTE_LENGTH = 500;
const FEEDBACK_KINDS: ReadonlySet<unknown> = new Set<CorrectionKind>(['false_positive', 'false_negative', 'confirmed_flag', 'confirmed_pass']);
const FEEDBACK_ERROR_STATUS = { 'not-found': 404, 'already-marked': 409, ineligible: 422 } as const;

function isFeedbackKind(value: unknown): value is CorrectionKind {
  return FEEDBACK_KINDS.has(value);
}

// snake_case DB row -> camelCase API shape, matching every other endpoint's convention.
function auditLogEntry(row: AuditLogRecord, contactName: string, feedback: FeedbackView | null, hasTrace: boolean, hasSeveralNumbers: boolean) {
  return {
    id: row.id,
    contactId: row.contact_id,
    chatId: hasSeveralNumbers ? chatOf(row) : null,
    contactName,
    direction: row.direction,
    message: row.message,
    classificationOk: Boolean(row.classification_ok),
    flagged: row.flagged === null ? null : Boolean(row.flagged),
    category: row.category,
    reason: row.reason,
    error: row.error,
    action: row.action,
    createdAt: row.created_at,
    judgedBy: row.judged_by,
    feedback,
    hasTrace,
  };
}

// Clamped so a malformed/huge ?limit= can't force an unbounded query.
function clampAuditLogLimit(raw: string | null): number {
  const parsed = Number(raw);
  if (!raw || !Number.isInteger(parsed) || parsed <= 0) return DEFAULT_AUDIT_LOG_LIMIT;
  return Math.min(parsed, MAX_AUDIT_LOG_LIMIT);
}

// Malformed/missing `before` is treated as "no cursor" instead of binding NaN into `id < ?`, which SQLite accepts but which always evaluates false.
function parseAuditLogCursor(raw: string | null): number | undefined {
  if (!raw) return undefined;
  const parsed = Number(raw);
  return Number.isInteger(parsed) ? parsed : undefined;
}

async function handleApi(
  req: IncomingMessage,
  res: ServerResponse,
  segments: string[],
  searchParams: URLSearchParams,
  deps: ControlServerDependencies,
): Promise<boolean> {
  const { manualOverride, contactDirectory, profilePhotos, monitoredContacts, auditLog, feedback, ruleSuggestions, blocks, traces, merging } = deps;

  // Server-Sent Events: pushes a `data: <topic>` line whenever contacts,
  // the roster, or the audit log changes (see src/store/events.ts), so the
  // control app can refetch immediately instead of waiting for its
  // fallback poll. One-way and text-only, so plain SSE over this server's
  // existing http.Server needs no extra dependency or protocol upgrade —
  // unlike a WebSocket, it also reconnects on its own via the browser's
  // built-in EventSource.
  if (req.method === 'GET' && segments.length === 1 && segments[0] === 'events') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write(':ok\n\n');
    const unsubscribe = onControlEvent((topic) => res.write(`data: ${topic}\n\n`));
    const heartbeat = setInterval(() => res.write(':hb\n\n'), SSE_HEARTBEAT_MS);
    req.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
    return true;
  }

  if (req.method === 'GET' && segments.length === 1 && segments[0] === 'contacts') {
    const selfId = deps.getSelfId();
    const monitoredIds = new Set(monitoredContacts.list().map(({ contactId }) => contactId));
    const overviewOf = manualOverride.getOverview();
    const photoPathOf = profilePhotos.photoPaths();
    const merged = merging.listMerged();
    const known = new Map(contactDirectory.list().map((contact) => [contact.id, contact]));
    const hidden = new Set([...merged].flatMap(([personId, numbers]) => (known.has(personId) ? numbers : [])));
    const contacts = [...known.values()].filter(({ id }) => !hidden.has(id)).map((c) => ({
      ...c,
      lastMessageAt: Math.max(...[c.id, ...(merged.get(c.id) ?? [])].map((id) => known.get(id)?.lastMessageAt ?? 0)) || null,
      numbers: [c.id, ...(merged.get(c.id) ?? [])],
      monitored: monitoredIds.has(c.id),
      isSelf: c.id === selfId,
      allowSelf: deps.allowSelf,
      ...overviewOf(c.id),
      photoUrl: photoPathOf(c.id),
    }));
    sendJson(res, 200, contacts);
    return true;
  }

  if (req.method === 'POST' && segments.length === 3 && segments[0] === 'contacts' && (segments[2] === 'merge' || segments[2] === 'separate')) {
    if (!requireJsonContentType(req, res)) return true;
    const body = await readValidatedJsonBody(req, res);
    if (body === undefined) return true;
    const other = typeof body === 'object' && body !== null && 'contactId' in body ? body.contactId : undefined;
    const personId = merging.personOf(segments[1]);
    if (typeof other !== 'string' || ![personId, other].every(isIndividualJid)) {
      sendJson(res, 400, { error: 'contactId must be an individual contact, not a group or broadcast list' });
      return true;
    }
    if ([personId, merging.personOf(other)].includes(deps.getSelfId() ?? '')) {
      sendJson(res, 400, { error: "You can't merge your own account" });
      return true;
    }
    if (segments[2] === 'separate' && merging.personOf(other) !== personId) {
      sendJson(res, CONFLICT, { error: 'This number is not merged into this contact' });
      return true;
    }
    const outcome = segments[2] === 'merge' ? await merging.merge(personId, other) : await merging.separate(other);
    if (outcome.ok) sendJson(res, 200, { numbers: outcome.numbers });
    else sendJson(res, outcome.reason === 'refused' ? CONFLICT : INTERNAL_ERROR, { error: outcome.error });
    return true;
  }

  // A failed lookup/download is a 404 too, not a 5xx: either way the
  // frontend's only move is falling back to initials, and profile-photos.ts
  // has already logged why.
  if (req.method === 'GET' && segments.length === 3 && segments[0] === 'contacts' && segments[2] === 'photo') {
    const contactId = segments[1];
    const result = isIndividualJid(contactId) ? await profilePhotos.getPhoto(contactId) : { ok: true as const, photo: null };
    if (!result.ok || !result.photo) {
      sendJson(res, 404, { error: 'no photo' });
      return true;
    }
    sendPhoto(res, result.photo);
    return true;
  }

  if (req.method === 'GET' && segments.length === 1 && segments[0] === 'stats') {
    sendJson(res, 200, {
      monitoredCount: monitoredContacts.list().length,
      activeBlocks: blocks.countActive(),
      ...auditLog.getStats(),
    });
    return true;
  }

  if (req.method === 'GET' && segments.length === 1 && segments[0] === 'audit-log') {
    const contactFilter = searchParams.get('contactId');
    const limit = clampAuditLogLimit(searchParams.get('limit'));
    // Fetch one extra row so a page that exactly fills `limit` can be told apart from
    // one that's actually the last page, instead of always assuming there's a next page.
    const rows = auditLog.getPage({
      contactId: contactFilter ? merging.personOf(contactFilter) : undefined,
      action: searchParams.get('action') ?? undefined,
      search: searchParams.get('search') ?? undefined,
      before: parseAuditLogCursor(searchParams.get('before')),
      limit: limit + 1,
    });
    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const contactNames = new Map<string, string>();
    const contactName = (contactId: string): string => {
      let name = contactNames.get(contactId);
      if (name === undefined) {
        name = contactDirectory.get(contactId).name;
        contactNames.set(contactId, name);
      }
      return name;
    };
    const pageFeedback = feedback.view(pageRows);
    const merged = merging.listMerged();
    const traced = traces.withTrace(pageRows.map((row) => row.id));
    const entries = pageRows.map((row) => auditLogEntry(row, contactName(row.contact_id), pageFeedback.get(row.id) ?? null, traced.has(row.id), merged.has(row.contact_id)));
    const nextBefore = hasMore ? pageRows[pageRows.length - 1].id : null;
    sendJson(res, 200, { entries, nextBefore });
    return true;
  }

  if (req.method === 'GET' && segments.length === 3 && segments[0] === 'audit-log' && segments[2] === 'trace') {
    const exchanges = traces.get(Number(segments[1]));
    if (exchanges) sendJson(res, 200, { exchanges });
    else sendJson(res, 404, { error: 'nothing was recorded for this message' });
    return true;
  }

  if (segments.length === 3 && segments[0] === 'audit-log' && segments[2] === 'feedback' && (req.method === 'POST' || req.method === 'DELETE')) {
    const auditLogId = Number(segments[1]);
    if (!Number.isInteger(auditLogId) || auditLogId <= 0) {
      sendJson(res, 400, { error: 'audit log id must be a positive integer' });
      return true;
    }
    if (req.method === 'DELETE') {
      const removal = feedback.remove(auditLogId);
      if (removal.ok) sendJson(res, 200, { feedback: null });
      else sendJson(res, FEEDBACK_ERROR_STATUS[removal.reason], { error: removal.error });
      return true;
    }
    if (!requireJsonContentType(req, res)) return true;
    const body = await readValidatedJsonBody(req, res);
    if (body === undefined) return true;
    const { kind, note } = (typeof body === 'object' && body !== null ? body : {}) as { kind?: unknown; note?: unknown };
    if (!isFeedbackKind(kind)) {
      sendJson(res, 400, { error: `kind must be one of ${[...FEEDBACK_KINDS].join(', ')}` });
      return true;
    }
    if (note !== undefined && (typeof note !== 'string' || note.length > MAX_FEEDBACK_NOTE_LENGTH)) {
      sendJson(res, 400, { error: `note must be a string of at most ${MAX_FEEDBACK_NOTE_LENGTH} characters` });
      return true;
    }
    const result = await feedback.give(auditLogId, kind, note?.trim());
    if (!result.ok) {
      sendJson(res, FEEDBACK_ERROR_STATUS[result.reason], { error: result.error });
      return true;
    }
    sendJson(res, 200, { feedback: feedback.view([result.entry]).get(auditLogId) ?? null });
    return true;
  }

  if (req.method === 'GET' && segments.length === 1 && segments[0] === 'meta') {
    sendJson(res, 200, { authRequired: Boolean(deps.allowedLogin), user: deps.allowedLogin ? readTailscaleIdentity(req) : null });
    return true;
  }

  if (req.method === 'GET' && segments.length === 1 && segments[0] === 'status') {
    sendJson(res, 200, { version: APP_VERSION, startedAt: STARTED_AT, serverTime: Date.now(), whatsapp: deps.getConnectionState() });
    return true;
  }

  if (req.method === 'GET' && segments.length === 1 && segments[0] === 'policy') {
    sendJson(res, 200, { text: getPolicyText() });
    return true;
  }

  if (req.method === 'POST' && segments.length === 1 && segments[0] === 'policy') {
    if (!requireJsonContentType(req, res)) return true;
    const body = await readValidatedJsonBody(req, res);
    if (body === undefined) return true;
    if (typeof body !== 'object' || body === null || !('text' in body) || typeof body.text !== 'string') {
      sendJson(res, 400, { error: 'text must be a string' });
      return true;
    }
    if (body.text.length > MAX_POLICY_LENGTH) {
      sendJson(res, 400, { error: `text must be at most ${MAX_POLICY_LENGTH} characters` });
      return true;
    }
    const result = setPolicyText(body.text);
    if (!result.ok) {
      sendJson(res, 400, { error: result.error });
      return true;
    }
    sendJson(res, 200, { text: getPolicyText() });
    return true;
  }

  if (segments.length === 2 && segments[0] === 'rules' && segments[1] === 'suggestion') {
    if (req.method === 'POST') {
      if (!requireJsonContentType(req, res)) return true;
      const body = await readValidatedJsonBody(req, res);
      if (body === undefined) return true;
      const scope = typeof body === 'object' && body !== null && 'scope' in body ? body.scope : undefined;
      if (typeof scope !== 'string' || scope === '') {
        sendJson(res, 400, { error: `scope must be '${GLOBAL_SCOPE}' or a contact id` });
        return true;
      }
      if (!ruleSuggestions.start(scope)) {
        sendJson(res, CONFLICT, { error: 'another rule suggestion is still running' });
        return true;
      }
    } else if (req.method === 'DELETE') {
      ruleSuggestions.discard();
    }
    if (req.method === 'POST' || req.method === 'DELETE' || req.method === 'GET') {
      const host = apiHost();
      const scope = searchParams.get('scope');
      // Only an API has a quota to warn about.
      sendJson(res, 200, { apiHost: host, estimate: host && scope ? ruleSuggestions.estimate(scope) : null, suggestion: ruleSuggestions.current() });
      return true;
    }
  }

  const modelsProvider = segments.length === 2 && segments[1] === 'models' ? MODEL_PROVIDERS.get(segments[0]) : undefined;
  if (req.method === 'GET' && modelsProvider) {
    const result = await (deps.listModels ?? listInstalledModels)(modelsProvider);
    if (!result.ok) {
      sendJson(res, BAD_GATEWAY, { error: result.error });
      return true;
    }
    sendJson(res, 200, { models: result.models });
    return true;
  }

  if (req.method === 'POST' && segments.length === 2 && segments[0] === 'llm' && segments[1] === 'model-chain') {
    if (!requireJsonContentType(req, res)) return true;
    const body = await readValidatedJsonBody(req, res);
    if (body === undefined) return true;
    if (typeof body !== 'object' || body === null || !('models' in body) || !Array.isArray(body.models) || !body.models.every((name) => typeof name === 'string')) {
      sendJson(res, 400, { error: 'models must be a list of strings' });
      return true;
    }
    const result = setModelChain(body.models);
    sendJson(res, result.ok ? 200 : 400, result.ok ? {} : { error: result.error });
    return true;
  }

  if (req.method === 'GET' && segments.length === 1 && segments[0] === 'settings') {
    sendJson(res, 200, listSettings());
    return true;
  }

  if (req.method === 'POST' && segments.length === 2 && segments[0] === 'settings') {
    if (!requireJsonContentType(req, res)) return true;
    const body = await readValidatedJsonBody(req, res);
    if (body === undefined) return true;
    if (typeof body !== 'object' || body === null || !('value' in body) || typeof body.value !== 'string') {
      sendJson(res, 400, { error: 'value must be a string' });
      return true;
    }
    const result = setSetting(segments[1], body.value);
    if (!result.ok) {
      sendJson(res, 400, { error: result.error });
      return true;
    }
    sendJson(res, 200, { key: segments[1], value: listSettings().find(({ key }) => key === segments[1])?.value });
    return true;
  }

  if (segments[0] === 'push') return handlePushRoute(req, res, segments, deps.sendPush);

  if (segments[0] !== 'roster') return false;

  if (req.method === 'GET' && segments.length === 1) {
    sendJson(res, 200, monitoredContacts.list().map((row) => rosterEntry(row, deps)));
    return true;
  }

  if (req.method === 'POST' && segments.length === 1) {
    if (!requireJsonContentType(req, res)) return true;
    const body = await readValidatedJsonBody(req, res);
    if (body === undefined) return true;
    if (typeof body !== 'object' || body === null || !('contactId' in body) || typeof body.contactId !== 'string' || body.contactId.length === 0) {
      sendJson(res, 400, { error: 'contactId must be a non-empty string' });
      return true;
    }
    if (!isIndividualJid(body.contactId)) {
      sendJson(res, 400, { error: 'contactId must be an individual contact, not a group or broadcast list' });
      return true;
    }
    if (!deps.allowSelf && body.contactId === deps.getSelfId()) {
      sendJson(res, 400, { error: 'Moderating your own account is disabled — set TEST_ALLOW_SELF=1 to enable it for testing' });
      return true;
    }
    const personId = merging.personOf(body.contactId);
    monitoredContacts.add(personId);
    const contact = monitoredContacts.get(personId);
    if (!contact) {
      sendJson(res, 500, { error: 'monitored contact could not be loaded' });
      return true;
    }
    sendJson(res, 201, rosterEntry(contact, deps));
    return true;
  }

  if (segments.length === 2 && req.method === 'DELETE') {
    const removed = monitoredContacts.remove(merging.personOf(segments[1]));
    if (!removed) {
      sendJson(res, 404, { error: 'not monitored' });
      return true;
    }
    sendJson(res, 200, { removed: true });
    return true;
  }

  if (segments.length === 3 && req.method === 'POST') {
    const [, requestedId, action] = segments;
    if (!requestedId || !action) return false;
    const contactId = merging.personOf(requestedId);

    if (isOverrideCommand(action)) {
      // Strikes and a block outlive the roster row (removeMonitored leaves them), so clearing them must work for a contact no longer moderated.
      const needsRoster = !STATE_CLEARING_COMMANDS.has(action);
      if (needsRoster && !monitoredContacts.isMonitored(contactId)) {
        sendJson(res, 404, { error: 'not monitored' });
        return true;
      }
      if (!requireJsonContentType(req, res)) return true;
      const message = await manualOverride.runCommand(contactId, action);
      sendJson(res, 200, { message, ...manualOverride.getStatus(contactId) });
      return true;
    }

    if (action === 'block') {
      if (!requireJsonContentType(req, res)) return true;
      if (!isIndividualJid(contactId)) {
        sendJson(res, 400, { error: 'contactId must be an individual contact, not a group or broadcast list' });
        return true;
      }
      if (contactId === deps.getSelfId()) {
        sendJson(res, 400, { error: "You can't block your own account" });
        return true;
      }
      const body = await readValidatedJsonBody(req, res);
      if (body === undefined) return true;
      // Required, so that a request which lost its end date can't turn into a block without one.
      const unblockAt = typeof body === 'object' && body !== null && 'unblockAt' in body ? body.unblockAt : undefined;
      if (!isUnblockTime(unblockAt)) {
        sendJson(res, 400, { error: 'unblockAt must be a time in the future in epoch milliseconds, or null for no end date' });
        return true;
      }
      const outcome = await manualOverride.block(contactId, unblockAt);
      if (!outcome.ok) {
        sendJson(res, INTERNAL_ERROR, { error: outcome.error });
        return true;
      }
      sendJson(res, 200, manualOverride.getStatus(contactId));
      return true;
    }

    if (action === 'escalation') {
      if (!requireJsonContentType(req, res)) return true;
      const body = await readValidatedJsonBody(req, res);
      if (body === undefined) return true;
      if (typeof body !== 'object' || body === null || !('enabled' in body) || typeof body.enabled !== 'boolean') {
        sendJson(res, 400, { error: 'enabled must be a boolean' });
        return true;
      }
      const updated = monitoredContacts.setEscalationEnabled(contactId, body.enabled);
      if (!updated) {
        sendJson(res, 404, { error: 'not monitored' });
        return true;
      }
      sendJson(res, 200, { escalationEnabled: body.enabled });
      return true;
    }

    if (action === 'context' || action === 'about') {
      const { maxLength, set } = action === 'context' ? { maxLength: MAX_CONTEXT_LENGTH, set: monitoredContacts.setContext } : { maxLength: MAX_ABOUT_LENGTH, set: monitoredContacts.setAbout };
      if (!requireJsonContentType(req, res)) return true;
      const body = await readValidatedJsonBody(req, res);
      if (body === undefined) return true;
      const text = typeof body === 'object' && body !== null ? (body as Record<string, unknown>)[action] : undefined;
      if (typeof text !== 'string') {
        sendJson(res, 400, { error: `${action} must be a string` });
        return true;
      }
      if (text.length > maxLength) {
        sendJson(res, 400, { error: `${action} must be at most ${maxLength} characters` });
        return true;
      }
      const updated = set(contactId, text);
      if (!updated) {
        sendJson(res, 404, { error: 'not monitored' });
        return true;
      }
      sendJson(res, 200, { [action]: monitoredContacts.get(contactId)?.[action] ?? null });
      return true;
    }

    if (action === 'call-nuisance-threshold') {
      if (!requireJsonContentType(req, res)) return true;
      const body = await readValidatedJsonBody(req, res);
      if (body === undefined) return true;
      if (typeof body !== 'object' || body === null || !('threshold' in body)) {
        sendJson(res, 400, { error: 'threshold must be a non-negative integer, or null to use the global default' });
        return true;
      }
      const { threshold } = body as { threshold: unknown };
      if (threshold !== null && (typeof threshold !== 'number' || !Number.isInteger(threshold) || threshold < 0)) {
        sendJson(res, 400, { error: 'threshold must be a non-negative integer, or null to use the global default' });
        return true;
      }
      const updated = monitoredContacts.setCallNuisanceThreshold(contactId, threshold);
      if (!updated) {
        sendJson(res, 404, { error: 'not monitored' });
        return true;
      }
      sendJson(res, 200, { callNuisance: { ...manualOverride.getStatus(contactId).callNuisance, thresholdOverride: threshold } });
      return true;
    }

    if (action === 'block-backoff-max') {
      if (!requireJsonContentType(req, res)) return true;
      const body = await readValidatedJsonBody(req, res);
      if (body === undefined) return true;
      if (typeof body !== 'object' || body === null || !('maxDurationMs' in body)) {
        sendJson(res, 400, { error: 'maxDurationMs must be a positive integer, or null to use the global cap' });
        return true;
      }
      const { maxDurationMs } = body as { maxDurationMs: unknown };
      if (maxDurationMs !== null && (typeof maxDurationMs !== 'number' || !Number.isSafeInteger(maxDurationMs) || maxDurationMs < 1)) {
        sendJson(res, 400, { error: 'maxDurationMs must be a positive integer, or null to use the global cap' });
        return true;
      }
      const overrideMaxMs = maxDurationMs as number | null;
      const updated = monitoredContacts.setBlockBackoffMax(contactId, overrideMaxMs);
      if (!updated) {
        sendJson(res, 404, { error: 'not monitored' });
        return true;
      }
      sendJson(res, 200, {
        blockBackoff: {
          maxDurationMs: overrideMaxMs ?? getNumberSetting('BLOCK_BACKOFF_MAX_MS'),
          maxDurationOverrideMs: overrideMaxMs,
        },
      });
      return true;
    }
  }

  return false;
}

async function handleRequest(req: IncomingMessage, res: ServerResponse, deps: ControlServerDependencies): Promise<void> {
  const { allowedLogin } = deps;
  const { pathname, searchParams } = new URL(req.url ?? '/', `http://${LOOPBACK_HOST}`);

  if (req.method === 'GET' && isPublicFile(pathname) && serveDistFile(res, pathname)) {
    return;
  }

  if (allowedLogin && !verifyTailscaleIdentity(req, allowedLogin)) {
    logger.warn({ login: req.headers['tailscale-user-login'] ?? null }, 'rejected: no matching Tailscale identity');
    sendJson(res, 403, { error: 'forbidden' });
    return;
  }

  const isRootPage = req.method === 'GET' && pathname === '/';
  if (isRootPage) {
    let indexHtml;
    try {
      indexHtml = readFileSync(resolve(DIST_DIR, 'index.html'), 'utf8');
    } catch (err) {
      logger.error({ error: err instanceof Error ? err.message : String(err) }, 'web/dist/index.html missing — run `npm run build:web`');
      sendJson(res, 503, { error: 'frontend not built' });
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(indexHtml);
    return;
  }

  const segments = apiSegments(pathname);
  if (segments === undefined) {
    sendJson(res, 400, { error: 'malformed path' });
    return;
  }
  if (segments && (await handleApi(req, res, segments, searchParams, deps))) return;

  sendJson(res, 404, { error: 'not found' });
}

/**
 * Creates the manual-override control server (issues #29, #32): a static
 * page plus a small JSON API in front of src/override/manual-override.ts's
 * routines, src/whatsapp/contact-directory.ts's known-contacts list, and
 * src/store/monitored-contacts.ts's roster. Always runs — there is no
 * "moderate with no control app" mode, since the roster can only be edited
 * from here.
 *
 * Auth is opt-in, driven entirely by whether `allowedLogin` is set:
 *
 * - **Set**: binds loopback-only and requires every `GET /` and `/api/*`
 *   request to carry a matching `Tailscale-User-Login` header — see
 *   docs/decisions.md "Web control app: back to trusting the header (issue
 *   #29, twice revisited)": `verifyTailscaleIdentity` trusts the header
 *   `tailscale serve` sets when proxying a tailnet request to this app. No
 *   shared secret, no cookie, no bootstrap step — a plain visit to the
 *   tailnet URL just works, every time. **Deliberately single-factor**: an
 *   earlier revision tried closing the local-forgery gap (any other
 *   process/user on this host connecting to this port directly, since the
 *   loopback bind stops only *remote* access) via tailscaled's LocalAPI
 *   `whois`, but that doesn't work for a `tailscale serve`-proxied backend —
 *   see the decisions.md entry for why. Accepted for a single-operator host
 *   where the operator is the only account with shell access to the
 *   machine.
 * - **Unset**: binds every interface and skips the identity check entirely
 *   — anyone who can reach the host on this port can open the control app.
 *   This is the default so the app never refuses to start for lack of a
 *   Tailscale login; `GET /api/meta`'s `authRequired: false` is what the
 *   frontend uses to show a standing warning banner about it.
 *
 * `GET /favicon.svg` and `GET /assets/*` (the Vite-built frontend's JS/CSS/
 * font bundle) are the only exceptions, checked before the identity check:
 * none of these files contain anything secret — see docs/decisions.md
 * "Control page styling" for the full reasoning.
 *
 * State-changing POSTs additionally require `Content-Type: application/json`
 * (a CSRF defense — see the inline comments at each check). `DELETE` doesn't
 * need the same check: unlike POST, DELETE isn't a CORS-safelisted method,
 * so a cross-origin request already forces a preflight regardless of
 * Content-Type. This server never sends `Access-Control-Allow-Origin`, so a
 * forced preflight blocks the real cross-origin request outright.
 *
 * `close()` force-closes every connection (not just idle ones) rather than
 * waiting for in-flight requests to finish on their own, so a slow command
 * (e.g. an unblock awaiting WhatsApp) can never block shutdown.
 *
 * @param {{
 *   manualOverride: {
 *     isPaused: (contactId: string) => boolean,
 *     getStatus: (contactId: string) => object,
 *     getOverview: () => (contactId: string) => { strikeCount: number, block: { unblockAt: number | null } | null },
 *     block: (contactId: string, unblockAt: number | null) => Promise<{ ok: true } | { ok: false, error: string }>,
 *     runCommand: (contactId: string, command: string) => Promise<string | null>,
 *   },
 *   contactDirectory: { list: () => object[], get: (contactId: string) => object },
 *   profilePhotos: {
 *     photoPaths: () => (contactId: string) => string | null,
 *     getPhoto: (contactId: string) => Promise<{ ok: true, photo: { body: Buffer, contentType: string } | null } | { ok: false, error: string }>,
 *   },
 *   monitoredContacts: {
 *     list: () => { contactId: string, escalationEnabled: boolean, context: string | null }[],
 *     isMonitored: (contactId: string) => boolean,
 *     get: (contactId: string) => { contactId: string, escalationEnabled: boolean, context: string | null } | undefined,
 *     add: (contactId: string) => void,
 *     remove: (contactId: string) => boolean,
 *     setEscalationEnabled: (contactId: string, enabled: boolean) => boolean,
 *     setContext: (contactId: string, context: string | null) => boolean,
 *     setAbout: (contactId: string, about: string | null) => boolean,
 *     setCallNuisanceThreshold: (contactId: string, threshold: number | null) => boolean,
 *     setBlockBackoffMax: (contactId: string, maxMs: number | null) => boolean,
 *   },
 *   auditLog: { getPage: (filter: object) => object[], getStats: () => object },
 *   feedback: {
 *     view: (entries: object[]) => Map<number, object>,
 *     give: (auditLogId: number, kind: string, note?: string) => Promise<{ ok: true, entry: object } | { ok: false, reason: string, error: string }>,
 *     remove: (auditLogId: number) => { ok: true } | { ok: false, reason: string, error: string },
 *   },
 *   ruleSuggestions: { current: () => object | null, estimate: (scope: string) => object | null, start: (scope: string) => boolean, discard: () => void },
 *   blocks: { countActive: () => number },
 *   allowedLogin: string | undefined,
 * }} deps
 * @returns {{ listen: (port: number) => Promise<number>, close: () => Promise<void> }}
 */
export function createControlServer(deps: ControlServerDependencies): { listen: (port: number) => Promise<number>; close: () => Promise<void> } {
  if (!existsSync(resolve(DIST_DIR, 'index.html'))) {
    throw new Error(`${DIST_DIR}/index.html not found — run \`npm run build:web\` before starting the server`);
  }

  const server = createServer((req, res) => {
    handleRequest(req, res, deps).catch((err) => {
      logger.error({ error: err instanceof Error ? err.message : String(err) }, 'request handler failed');
      if (!res.headersSent) sendJson(res, 500, { error: 'internal error' });
    });
  });

  const bindHost = deps.allowedLogin ? LOOPBACK_HOST : ALL_INTERFACES_HOST;

  return {
    listen: (port) =>
      new Promise<number>((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, bindHost, () => {
          server.removeListener('error', reject);
          const address = server.address();
          if (!address || typeof address === 'string') {
            reject(new Error('control server did not bind to a TCP address'));
            return;
          }
          const boundPort = (address as AddressInfo).port;
          if (deps.allowedLogin) {
            logger.info({ port: boundPort }, `control server listening on ${bindHost} (loopback only)`);
          } else {
            logger.warn({ port: boundPort }, `control server listening on ${bindHost} (all interfaces, no ALLOWED_TAILSCALE_LOGIN set) — anyone on your local network can open it`);
          }
          printSuccessBanner([`Control app running at ${getControlAppUrl(boundPort, deps.allowedLogin)}`]);
          resolve(boundPort);
        });
      }),
    close: () =>
      new Promise<void>((resolve) => {
        // See createControlServer's doc comment: force-close rather than wait for in-flight requests to finish.
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}
