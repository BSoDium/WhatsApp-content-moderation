import type { IncomingMessage, ServerResponse } from 'node:http';
import { createLogger } from '../cli/logger.ts';

const logger = createLogger('http-json');

export function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) });
  res.end(payload);
}

// Most bodies this server accepts are a handful of fields (a contactId
// string, an `enabled` boolean); the policy/context editors are the
// exception, up to MAX_POLICY_LENGTH characters of free text. This ceiling
// is comfortably above that (worst case, multi-byte UTF-8) — a defense
// against a request (from any other local process; this port is
// loopback-only but not restricted to this app — see createControlServer's
// doc comment in control-server.ts) that never stops sending data, not a real payload budget.
const MAX_JSON_BODY_BYTES = 262_144;

class PayloadTooLargeError extends Error {}

function readJsonBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let data = '';
    let bytes = 0;
    req.on('data', (chunk: Buffer) => {
      bytes += chunk.length;
      if (bytes > MAX_JSON_BODY_BYTES) {
        req.destroy();
        reject(new PayloadTooLargeError(`request body exceeded ${MAX_JSON_BODY_BYTES} bytes`));
        return;
      }
      data += chunk;
    });
    req.on('end', () => {
      if (!data) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

// CSRF guard (forces a CORS preflight on cross-origin requests) — see createControlServer's doc comment in control-server.ts.
function hasJsonContentType(req: IncomingMessage): boolean {
  return req.headers['content-type']?.split(';')[0].trim() === 'application/json';
}

export function requireJsonContentType(req: IncomingMessage, res: ServerResponse): boolean {
  if (hasJsonContentType(req)) return true;
  sendJson(res, 415, { error: 'Content-Type must be application/json' });
  return false;
}

export async function readValidatedJsonBody(req: IncomingMessage, res: ServerResponse): Promise<unknown | undefined> {
  try {
    return await readJsonBody(req);
  } catch (err) {
    if (err instanceof PayloadTooLargeError) {
      logger.warn({ error: err.message }, 'rejected: request body too large');
      sendJson(res, 413, { error: 'request body too large' });
      return undefined;
    }
    logger.warn({ error: err instanceof Error ? err.message : String(err) }, 'rejected: invalid JSON body');
    sendJson(res, 400, { error: 'invalid JSON body' });
    return undefined;
  }
}
