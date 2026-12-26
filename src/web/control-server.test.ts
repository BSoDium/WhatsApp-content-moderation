import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

// GET/POST /api/policy and /api/settings go through the real settings store
// (control-server.ts imports it directly, not via injected deps like every
// other route here), so this suite needs its own isolated DB like the store
// test files do.
process.env.DB_PATH = 'data/test-control-server.test.sqlite';

const { createControlServer, getControlAppUrl } = await import('./control-server.ts');
const { getRawSetting } = await import('../store/settings.ts');
const { getPolicyText } = await import('../classifier/policy.ts');

after(() => {
  for (const ext of ['', '-wal', '-shm']) rmSync(`${process.env.DB_PATH}${ext}`, { force: true });
});

const DIST_ASSETS_DIR = join(dirname(fileURLToPath(import.meta.url)), '../../web/dist/assets');

const ALLOWED = 'alice@github';
const DEFAULT_BLOCK_BACKOFF_MAX_MS = 7 * 24 * 60 * 60 * 1000;

function makeOverride() {
  const paused = new Map();
  const calls = [];
  return {
    calls,
    isPaused: (contactId) => paused.get(contactId) ?? false,
    getStatus: (contactId) => ({
      paused: paused.get(contactId) ?? false,
      strikeCount: 2,
      block: null,
      callNuisance: { unansweredCount: 0, strikeCount: 0, threshold: 2 },
    }),
    getOverview: () => () => ({ strikeCount: 2, block: null }),
    block: async (contactId, unblockAt) => {
      calls.push([contactId, 'block', unblockAt]);
      return contactId.startsWith('refused') ? { ok: false, error: 'not connected' } : { ok: true };
    },
    runCommand: async (contactId, command) => {
      calls.push([contactId, command]);
      switch (command) {
        case 'pause':
          paused.set(contactId, true);
          return 'Moderation paused.';
        case 'resume':
          paused.set(contactId, false);
          return 'Moderation resumed.';
        case 'unblock':
          return 'Contact unblocked.';
        case 'reset-strikes':
          return 'Strikes reset.';
        default:
          return null;
      }
    },
  };
}

function makeContactDirectory(entries = []) {
  const byId = new Map(entries.map((e) => [e.id, e]));
  return {
    list: () => Array.from(byId.values()),
    get: (contactId) => byId.get(contactId) ?? { id: contactId, name: contactId },
  };
}

const JPEG_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

function makeProfilePhotos(photos = {}) {
  const calls = [];
  return {
    calls,
    photoPaths: () => (contactId) => (contactId in photos ? `/api/contacts/${encodeURIComponent(contactId)}/photo?v=1` : null),
    getPhoto: async (contactId) => {
      calls.push(contactId);
      const entry = photos[contactId];
      if (entry instanceof Error) return { ok: false, error: entry.message };
      return { ok: true, photo: entry ?? null };
    },
  };
}

function makeMonitoredContacts(initial = []) {
  const roster = new Map(initial.map((row) => [row.contactId, { context: null, about: null, callNuisanceThreshold: null, blockBackoffMaxMs: null, ...row }]));
  return {
    list: () => Array.from(roster.values()),
    isMonitored: (contactId) => roster.has(contactId),
    get: (contactId) => roster.get(contactId),
    add: (contactId) => {
      if (!roster.has(contactId))
        roster.set(contactId, { contactId, escalationEnabled: true, addedAt: Date.now(), context: null, about: null, callNuisanceThreshold: null, blockBackoffMaxMs: null });
    },
    remove: (contactId) => roster.delete(contactId),
    setEscalationEnabled: (contactId, enabled) => {
      const row = roster.get(contactId);
      if (!row) return false;
      row.escalationEnabled = enabled;
      return true;
    },
    setContext: (contactId, context) => {
      const row = roster.get(contactId);
      if (!row) return false;
      // Mirrors the real store's normalization (monitored-contacts.ts) so
      // this fixture doesn't mask a regression in it.
      row.context = context?.trim() ? context.trim() : null;
      return true;
    },
    setAbout: (contactId, about) => {
      const row = roster.get(contactId);
      if (!row) return false;
      row.about = about?.trim() || null;
      return true;
    },
    setCallNuisanceThreshold: (contactId, threshold) => {
      const row = roster.get(contactId);
      if (!row) return false;
      row.callNuisanceThreshold = threshold;
      return true;
    },
    setBlockBackoffMax: (contactId, maxMs) => {
      const row = roster.get(contactId);
      if (!row) return false;
      row.blockBackoffMaxMs = maxMs;
      return true;
    },
  };
}

function makeAuditLog(rows = []) {
  return {
    calls: [],
    getPage(filter) {
      this.calls.push(filter);
      let filtered = rows;
      if (filter.contactId) filtered = filtered.filter((r) => r.contact_id === filter.contactId);
      if (filter.action) filtered = filtered.filter((r) => r.action === filter.action);
      if (filter.search) filtered = filtered.filter((r) => r.message.toLowerCase().includes(filter.search.toLowerCase()));
      if (filter.before !== undefined) filtered = filtered.filter((r) => r.id < filter.before);
      return filtered.slice(0, filter.limit ?? 50);
    },
    getStats: () => ({ totalLogged: rows.length, totalFlaggedDeleted: 0, totalWarningsSent: 0, totalClassifierErrors: 0, byCategory: [] }),
  };
}

function makeMerging(links = {}) {
  const calls = [];
  return {
    calls,
    personOf: (contactId) => links[contactId] ?? contactId,
    listMerged: () => {
      const merged = new Map();
      for (const [number, personId] of Object.entries(links)) merged.set(personId, [...(merged.get(personId) ?? []), number]);
      return merged;
    },
    merge: async (contactId, other) => {
      calls.push(['merge', contactId, other]);
      return other.startsWith('refused') ? { ok: false, reason: 'failed', error: 'not connected' } : { ok: true, numbers: [contactId, other] };
    },
    separate: async (number) => {
      calls.push(['separate', number]);
      return { ok: true, numbers: [links[number]] };
    },
  };
}

function makeBlocks(activeCount = 0) {
  return { countActive: () => activeCount };
}

const FEEDBACK_VIEW = { kind: 'false_positive', note: null, createdAt: 5, undo: { strikeReverted: true, messageRestored: 'done', warningWithdrawn: 'pending', contactUnblocked: null, keepingStrike: 0 } };

function makeFeedback(result = { ok: true, entry: { id: 4 } }) {
  return {
    given: [],
    removed: [],
    views: new Map([[4, FEEDBACK_VIEW]]),
    view(entries) {
      return new Map(entries.filter(({ id }) => this.views.has(id)).map(({ id }) => [id, this.views.get(id)]));
    },
    async give(auditLogId, kind, note) {
      this.given.push({ auditLogId, kind, note });
      return result;
    },
    remove(auditLogId) {
      this.removed.push(auditLogId);
      return result;
    },
  };
}

function makeRuleSuggestions({ busy = false } = {}) {
  const started = [];
  let current = null;
  return {
    started,
    current: () => current,
    start: (scope) => {
      if (busy) return false;
      started.push(scope);
      current = { scope, status: 'running', rated: 0, others: 0, rule: null, test: null };
      return true;
    },
    discard: () => (current = null),
  };
}

async function withServer(
  {
    manualOverride = makeOverride(),
    contactDirectory = makeContactDirectory(),
    profilePhotos = makeProfilePhotos(),
    monitoredContacts = makeMonitoredContacts(),
    auditLog = makeAuditLog(),
    feedback = makeFeedback(),
    ruleSuggestions = makeRuleSuggestions(),
    traces = { withTrace: () => new Set(), get: () => null },
    blocks = makeBlocks(),
    merging = makeMerging(),
    getSelfId = () => null,
    getConnectionState = () => ({ status: 'open', since: 1, statusCode: null, outage: null }),
    allowSelf = false,
    listModels = undefined,
    // A distinct flag rather than an `allowedLogin` option defaulting to
    // ALLOWED: passing `allowedLogin: undefined` explicitly wouldn't override
    // a default-parameter fallback, since default destructuring treats an
    // explicit `undefined` the same as an omitted key.
    openAccess = false,
  } = {},
  run,
) {
  const server = createControlServer({ manualOverride, contactDirectory, profilePhotos, monitoredContacts, auditLog, feedback, ruleSuggestions, blocks, allowedLogin: openAccess ? undefined : ALLOWED, getSelfId, getConnectionState, allowSelf, listModels, traces, merging });
  const port = await server.listen(0);
  try {
    await run(`http://127.0.0.1:${port}`, { manualOverride, contactDirectory, profilePhotos, monitoredContacts, auditLog, feedback, blocks });
  } finally {
    await server.close();
  }
}

function authHeaders(extra = {}) {
  return { 'Tailscale-User-Login': ALLOWED, ...extra };
}

test('GET /assets/* (the built frontend bundle) is served with no auth headers at all', async () => {
  const assetNames = readdirSync(DIST_ASSETS_DIR);
  const jsFile = assetNames.find((name) => name.endsWith('.js'));
  const cssFile = assetNames.find((name) => name.endsWith('.css'));

  await withServer({}, async (base) => {
    const css = await fetch(`${base}/assets/${cssFile}`);
    assert.equal(css.status, 200);
    assert.match(css.headers.get('content-type'), /text\/css/);

    const js = await fetch(`${base}/assets/${jsFile}`);
    assert.equal(js.status, 200);
    assert.match(js.headers.get('content-type'), /javascript/);
  });
});

test('the files that make the app installable are served with no auth headers at all', async () => {
  const expected = { '/manifest.webmanifest': /manifest\+json/, '/manifest-mac.webmanifest': /manifest\+json/, '/sw.js': /javascript/, '/icons/icon-192.png': /image\/png/ };
  await withServer({}, async (base) => {
    for (const [path, contentType] of Object.entries(expected)) {
      const res = await fetch(`${base}${path}`);
      assert.equal(res.status, 200, path);
      assert.match(res.headers.get('content-type'), contentType);
    }
  });
});

test('the manifest has no fixed theme_color, which Chrome on Android would paint on the navigation bar in dark mode too', async () => {
  await withServer({}, async (base) => {
    const manifest = await (await fetch(`${base}/manifest.webmanifest`)).json();
    assert.equal('theme_color' in manifest, false);
    assert.equal(manifest.color_scheme_dark.theme_color, '#0a0a0a');
  });
});

test('the Mac manifest differs from the default one only in its maskable icon', async () => {
  await withServer({}, async (base) => {
    const [standard, mac] = await Promise.all(['', '-mac'].map(async (suffix) => (await fetch(`${base}/manifest${suffix}.webmanifest`)).text()));
    assert.notEqual(mac, standard);
    assert.equal(mac.replace('icon-maskable-mac-512', 'icon-maskable-512'), standard);
  });
});

test('rejects a request with no Tailscale-User-Login header', async () => {
  await withServer({}, async (base) => {
    const res = await fetch(`${base}/api/roster`);
    assert.equal(res.status, 403);
  });
});

test('rejects a request with a mismatched login', async () => {
  await withServer({}, async (base) => {
    const res = await fetch(`${base}/api/roster`, { headers: authHeaders({ 'Tailscale-User-Login': 'mallory@github' }) });
    assert.equal(res.status, 403);
  });
});

test('rejects an empty Tailscale-User-Login header', async () => {
  await withServer({}, async (base) => {
    const res = await fetch(`${base}/api/roster`, { headers: { 'Tailscale-User-Login': '' } });
    assert.equal(res.status, 403);
  });
});

test('GET / serves the static control page with no query param or cookie needed', async () => {
  await withServer({}, async (base) => {
    const res = await fetch(base, { headers: authHeaders() });
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /text\/html/);
    assert.match(await res.text(), /<html/i);
  });
});

test('GET / sets no cookie — identity is re-verified on every request, nothing to persist', async () => {
  await withServer({}, async (base) => {
    const res = await fetch(base, { headers: authHeaders() });
    assert.equal(res.headers.get('set-cookie'), null);
  });
});

test('GET /api/meta reports authRequired: true when allowedLogin is set', async () => {
  await withServer({}, async (base) => {
    const res = await fetch(`${base}/api/meta`, { headers: authHeaders() });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { authRequired: true, user: { login: ALLOWED, name: ALLOWED, pictureUrl: null, tailnet: null } });
  });
});

test('GET /api/meta surfaces the Tailscale display identity for the signed-in user', async () => {
  await withServer({}, async (base) => {
    const res = await fetch(`${base}/api/meta`, {
      headers: authHeaders({
        'Tailscale-User-Name': 'Alice Architect',
        'Tailscale-User-Profile-Pic': 'https://example.com/alice.png',
        'X-Forwarded-Host': 'whatsapp-curtain.tail1234.ts.net',
      }),
    });
    assert.deepEqual(await res.json(), {
      authRequired: true,
      user: { login: ALLOWED, name: 'Alice Architect', pictureUrl: 'https://example.com/alice.png', tailnet: 'tail1234.ts.net' },
    });
  });
});

test('GET /api/status reports version, start time and the WhatsApp connection state', async () => {
  const getConnectionState = () => ({ status: 'logged-out', since: 42, statusCode: 401, outage: { kind: 'logged-out', since: 40 } });
  await withServer({ getConnectionState }, async (base) => {
    const res = await fetch(`${base}/api/status`, { headers: authHeaders() });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(typeof body.version, 'string');
    assert.equal(typeof body.startedAt, 'number');
    assert.equal(typeof body.serverTime, 'number');
    assert.deepEqual(body.whatsapp, { status: 'logged-out', since: 42, statusCode: 401, outage: { kind: 'logged-out', since: 40 } });
  });
});

test('GET /api/status requires the Tailscale identity', async () => {
  await withServer({}, async (base) => {
    assert.equal((await fetch(`${base}/api/status`)).status, 403);
  });
});

test('with no allowedLogin, every route is reachable with no Tailscale-User-Login header at all', async () => {
  await withServer({ openAccess: true }, async (base) => {
    const meta = await fetch(`${base}/api/meta`);
    assert.equal(meta.status, 200);
    assert.deepEqual(await meta.json(), { authRequired: false, user: null });

    const roster = await fetch(`${base}/api/roster`);
    assert.equal(roster.status, 200);

    const page = await fetch(base);
    assert.equal(page.status, 200);
  });
});

test('no response ever carries Access-Control-Allow-Origin, so a cross-origin preflight can never succeed', async () => {
  await withServer({}, async (base) => {
    const get = await fetch(base, { headers: authHeaders() });
    assert.equal(get.headers.get('access-control-allow-origin'), null);

    const post = await fetch(`${base}/api/roster`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ contactId: 'cors-check@s.whatsapp.net' }),
    });
    assert.equal(post.headers.get('access-control-allow-origin'), null);
  });
});

test('GET /api/contacts merges the directory with the monitored flag', async () => {
  const contactDirectory = makeContactDirectory([
    { id: 'alice@s.whatsapp.net', name: 'Alice' },
    { id: 'bob@s.whatsapp.net', name: 'Bob' },
  ]);
  const monitoredContacts = makeMonitoredContacts([{ contactId: 'alice@s.whatsapp.net', escalationEnabled: true, addedAt: 1 }]);

  await withServer({ contactDirectory, monitoredContacts }, async (base) => {
    const res = await fetch(`${base}/api/contacts`, { headers: authHeaders() });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.deepEqual(
      body.sort((a, b) => a.id.localeCompare(b.id)),
      [
        { id: 'alice@s.whatsapp.net', name: 'Alice', monitored: true, isSelf: false, allowSelf: false, strikeCount: 2, block: null, photoUrl: null, numbers: ['alice@s.whatsapp.net'], lastMessageAt: null },
        { id: 'bob@s.whatsapp.net', name: 'Bob', monitored: false, isSelf: false, allowSelf: false, strikeCount: 2, block: null, photoUrl: null, numbers: ['bob@s.whatsapp.net'], lastMessageAt: null },
      ],
    );
  });
});

test('GET /api/contacts marks the self contact via isSelf and reports the allowSelf policy', async () => {
  const contactDirectory = makeContactDirectory([
    { id: 'alice@s.whatsapp.net', name: 'Alice' },
    { id: 'me@s.whatsapp.net', name: 'Me' },
  ]);

  await withServer({ contactDirectory, getSelfId: () => 'me@s.whatsapp.net', allowSelf: true }, async (base) => {
    const res = await fetch(`${base}/api/contacts`, { headers: authHeaders() });
    const body = await res.json();
    assert.deepEqual(
      body.sort((a, b) => a.id.localeCompare(b.id)),
      [
        { id: 'alice@s.whatsapp.net', name: 'Alice', monitored: false, isSelf: false, allowSelf: true, strikeCount: 2, block: null, photoUrl: null, numbers: ['alice@s.whatsapp.net'], lastMessageAt: null },
        { id: 'me@s.whatsapp.net', name: 'Me', monitored: false, isSelf: true, allowSelf: true, strikeCount: 2, block: null, photoUrl: null, numbers: ['me@s.whatsapp.net'], lastMessageAt: null },
      ],
    );
  });
});

test('GET /api/contacts includes a same-origin photo proxy path, never a CDN URL, for contacts that may have a photo', async () => {
  const contactDirectory = makeContactDirectory([
    { id: 'alice@s.whatsapp.net', name: 'Alice' },
    { id: 'bob@s.whatsapp.net', name: 'Bob' },
  ]);
  const profilePhotos = makeProfilePhotos({ 'alice@s.whatsapp.net': { body: JPEG_BYTES, contentType: 'image/jpeg' } });

  await withServer({ contactDirectory, profilePhotos }, async (base) => {
    const body = await (await fetch(`${base}/api/contacts`, { headers: authHeaders() })).json();
    const byId = Object.fromEntries(body.map((c) => [c.id, c.photoUrl]));
    assert.deepEqual(byId, {
      'alice@s.whatsapp.net': '/api/contacts/alice%40s.whatsapp.net/photo?v=1',
      'bob@s.whatsapp.net': null,
    });
  });
});

test('GET /api/contacts/:id/photo proxies the image bytes with an image content type and private caching', async () => {
  const profilePhotos = makeProfilePhotos({ 'alice@s.whatsapp.net': { body: JPEG_BYTES, contentType: 'image/jpeg' } });

  await withServer({ profilePhotos }, async (base) => {
    const res = await fetch(`${base}/api/contacts/alice%40s.whatsapp.net/photo?v=1`, { headers: authHeaders() });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'image/jpeg');
    assert.match(res.headers.get('cache-control'), /^private, max-age=\d+$/);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.deepEqual(Buffer.from(await res.arrayBuffer()), JPEG_BYTES);
    assert.deepEqual(profilePhotos.calls, ['alice@s.whatsapp.net']);
  });
});

test('GET /api/contacts/:id/photo is a clean 404 when the contact has no photo', async () => {
  await withServer({}, async (base) => {
    const res = await fetch(`${base}/api/contacts/bob%40s.whatsapp.net/photo`, { headers: authHeaders() });
    assert.equal(res.status, 404);
    assert.deepEqual(await res.json(), { error: 'no photo' });
  });
});

test('GET /api/contacts/:id/photo is a 404, not a 5xx, when the lookup failed (fail open to initials)', async () => {
  const profilePhotos = makeProfilePhotos({ 'alice@s.whatsapp.net': new Error('socket timed out') });

  await withServer({ profilePhotos }, async (base) => {
    const res = await fetch(`${base}/api/contacts/alice%40s.whatsapp.net/photo`, { headers: authHeaders() });
    assert.equal(res.status, 404);
    assert.doesNotMatch(await res.text(), /socket timed out/);
  });
});

test('GET /api/contacts/:id/photo never looks up a group or broadcast JID', async () => {
  const profilePhotos = makeProfilePhotos({ '123-456@g.us': { body: JPEG_BYTES, contentType: 'image/jpeg' } });

  await withServer({ profilePhotos }, async (base) => {
    const res = await fetch(`${base}/api/contacts/123-456%40g.us/photo`, { headers: authHeaders() });
    assert.equal(res.status, 404);
    assert.deepEqual(profilePhotos.calls, []);
  });
});

test('GET /api/contacts/:id/photo requires the Tailscale identity like every other /api route', async () => {
  const profilePhotos = makeProfilePhotos({ 'alice@s.whatsapp.net': { body: JPEG_BYTES, contentType: 'image/jpeg' } });

  await withServer({ profilePhotos }, async (base) => {
    const res = await fetch(`${base}/api/contacts/alice%40s.whatsapp.net/photo`);
    assert.equal(res.status, 403);
    assert.deepEqual(profilePhotos.calls, []);
  });
});

test('GET /api/roster returns one aggregate entry per monitored contact', async () => {
  const contactDirectory = makeContactDirectory([{ id: 'alice@s.whatsapp.net', name: 'Alice' }]);
  const monitoredContacts = makeMonitoredContacts([{ contactId: 'alice@s.whatsapp.net', escalationEnabled: false, addedAt: 1 }]);

  await withServer({ contactDirectory, monitoredContacts }, async (base) => {
    const res = await fetch(`${base}/api/roster`, { headers: authHeaders() });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), [
      {
        id: 'alice@s.whatsapp.net',
        name: 'Alice',
        escalationEnabled: false,
        context: null,
        about: null,
        paused: false,
        strikeCount: 2,
        block: null,
        callNuisance: { unansweredCount: 0, strikeCount: 0, threshold: 2, thresholdOverride: null },
        blockBackoff: { maxDurationMs: DEFAULT_BLOCK_BACKOFF_MAX_MS, maxDurationOverrideMs: null },
      },
    ]);
  });
});

test('GET /api/stats combines audit-log stats with the roster count and active block count', async () => {
  const monitoredContacts = makeMonitoredContacts([{ contactId: 'alice@s.whatsapp.net', escalationEnabled: true, addedAt: 1 }]);
  const auditLog = makeAuditLog([{ id: 1, contact_id: 'alice@s.whatsapp.net', action: 'delete+warn', message: 'bad' }]);
  const blocks = makeBlocks(2);

  await withServer({ monitoredContacts, auditLog, blocks }, async (base) => {
    const res = await fetch(`${base}/api/stats`, { headers: authHeaders() });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), {
      monitoredCount: 1,
      activeBlocks: 2,
      totalLogged: 1,
      totalFlaggedDeleted: 0,
      totalWarningsSent: 0,
      totalClassifierErrors: 0,
      byCategory: [],
    });
  });
});

test('GET /api/audit-log returns entries with the contact name resolved and a nextBefore cursor', async () => {
  const contactDirectory = makeContactDirectory([{ id: 'alice@s.whatsapp.net', name: 'Alice' }]);
  const auditLog = makeAuditLog([
    { id: 2, contact_id: 'alice@s.whatsapp.net', direction: 'them', message: 'bad message', classification_ok: 1, flagged: 1, category: 'harassment', reason: 'threat', error: null, action: 'delete+warn', created_at: 200 },
    { id: 1, contact_id: 'alice@s.whatsapp.net', direction: 'them', message: 'hey', classification_ok: 1, flagged: 0, category: 'none', reason: '', error: null, action: 'none', created_at: 100 },
  ]);

  await withServer({ contactDirectory, auditLog }, async (base) => {
    const res = await fetch(`${base}/api/audit-log?limit=1`, { headers: authHeaders() });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.deepEqual(body.entries, [
      {
        id: 2,
        contactId: 'alice@s.whatsapp.net',
        chatId: null,
        contactName: 'Alice',
        direction: 'them',
        message: 'bad message',
        classificationOk: true,
        flagged: true,
        category: 'harassment',
        reason: 'threat',
        error: null,
        action: 'delete+warn',
        createdAt: 200,
        feedback: null,
        hasTrace: false,
      },
    ]);
    assert.equal(body.nextBefore, 2);
  });
});

test('GET /api/audit-log forwards contactId/action/search filters and clamps an out-of-range limit', async () => {
  const auditLog = makeAuditLog([]);

  await withServer({ auditLog }, async (base) => {
    await fetch(`${base}/api/audit-log?contactId=${encodeURIComponent('alice@s.whatsapp.net')}&action=delete%2Bwarn&search=crypto&limit=99999`, {
      headers: authHeaders(),
    });
    assert.deepEqual(auditLog.calls, [{ contactId: 'alice@s.whatsapp.net', action: 'delete+warn', search: 'crypto', before: undefined, limit: 201 }]);
  });
});

test('POST /api/roster without JSON content-type is rejected (CSRF guard)', async () => {
  await withServer({}, async (base) => {
    const res = await fetch(`${base}/api/roster`, { method: 'POST', headers: authHeaders(), body: JSON.stringify({ contactId: 'x' }) });
    assert.equal(res.status, 415);
  });
});

test('POST /api/roster adds a contact and returns its roster entry', async () => {
  await withServer({}, async (base, { monitoredContacts }) => {
    const res = await fetch(`${base}/api/roster`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ contactId: 'new@s.whatsapp.net' }),
    });
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.id, 'new@s.whatsapp.net');
    assert.equal(monitoredContacts.isMonitored('new@s.whatsapp.net'), true);
  });
});

test('POST /api/roster rejects a group JID', async () => {
  await withServer({}, async (base, { monitoredContacts }) => {
    const res = await fetch(`${base}/api/roster`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ contactId: '1203630xxxx@g.us' }),
    });
    assert.equal(res.status, 400);
    assert.equal(monitoredContacts.isMonitored('1203630xxxx@g.us'), false);
  });
});

test('POST /api/roster rejects the self contact when TEST_ALLOW_SELF is not enabled', async () => {
  await withServer({ getSelfId: () => 'me@s.whatsapp.net', allowSelf: false }, async (base, { monitoredContacts }) => {
    const res = await fetch(`${base}/api/roster`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ contactId: 'me@s.whatsapp.net' }),
    });
    assert.equal(res.status, 400);
    assert.equal(monitoredContacts.isMonitored('me@s.whatsapp.net'), false);
  });
});

test('POST /api/roster allows the self contact when TEST_ALLOW_SELF is enabled', async () => {
  await withServer({ getSelfId: () => 'me@s.whatsapp.net', allowSelf: true }, async (base, { monitoredContacts }) => {
    const res = await fetch(`${base}/api/roster`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ contactId: 'me@s.whatsapp.net' }),
    });
    assert.equal(res.status, 201);
    assert.equal(monitoredContacts.isMonitored('me@s.whatsapp.net'), true);
  });
});

test('POST /api/roster rejects a missing/empty contactId', async () => {
  await withServer({}, async (base) => {
    const res = await fetch(`${base}/api/roster`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({}),
    });
    assert.equal(res.status, 400);
  });
});

test('POST /api/roster with malformed JSON returns 400', async () => {
  await withServer({}, async (base) => {
    const res = await fetch(`${base}/api/roster`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: 'not json',
    });
    assert.equal(res.status, 400);
  });
});

test('DELETE /api/roster/:contactId removes a monitored contact, decoding the JID', async () => {
  const monitoredContacts = makeMonitoredContacts([{ contactId: 'gone@s.whatsapp.net', escalationEnabled: true, addedAt: 1 }]);
  await withServer({ monitoredContacts }, async (base) => {
    const res = await fetch(`${base}/api/roster/${encodeURIComponent('gone@s.whatsapp.net')}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    assert.equal(res.status, 200);
    assert.equal(monitoredContacts.isMonitored('gone@s.whatsapp.net'), false);
  });
});

test('DELETE /api/roster/:contactId on an unmonitored contact returns 404', async () => {
  await withServer({}, async (base) => {
    const res = await fetch(`${base}/api/roster/${encodeURIComponent('nobody@s.whatsapp.net')}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    assert.equal(res.status, 404);
  });
});

test('POST /api/roster/:contactId/pause|resume|unblock route to the right contact', async () => {
  const monitoredContacts = makeMonitoredContacts([{ contactId: 'alice@s.whatsapp.net', escalationEnabled: true, addedAt: 1 }]);
  await withServer({ monitoredContacts }, async (base, { manualOverride }) => {
    const res = await fetch(`${base}/api/roster/${encodeURIComponent('alice@s.whatsapp.net')}/pause`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: '{}',
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.paused, true);
    assert.deepEqual(manualOverride.calls, [['alice@s.whatsapp.net', 'pause']]);
  });
});

test('POST /api/roster/:contactId/reset-strikes routes to the override and returns its message', async () => {
  const monitoredContacts = makeMonitoredContacts([{ contactId: 'alice@s.whatsapp.net', escalationEnabled: true, addedAt: 1 }]);
  await withServer({ monitoredContacts }, async (base, { manualOverride }) => {
    const res = await fetch(`${base}/api/roster/${encodeURIComponent('alice@s.whatsapp.net')}/reset-strikes`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: '{}',
    });
    assert.equal(res.status, 200);
    assert.deepEqual(manualOverride.calls, [['alice@s.whatsapp.net', 'reset-strikes']]);
  });
});

test('POST /api/roster/:contactId/pause without JSON content-type is rejected', async () => {
  const monitoredContacts = makeMonitoredContacts([{ contactId: 'alice@s.whatsapp.net', escalationEnabled: true, addedAt: 1 }]);
  await withServer({ monitoredContacts }, async (base) => {
    const res = await fetch(`${base}/api/roster/${encodeURIComponent('alice@s.whatsapp.net')}/pause`, {
      method: 'POST',
      headers: authHeaders(),
    });
    assert.equal(res.status, 415);
  });
});

test('POST /api/roster/:contactId/pause|resume on an unmonitored contact returns 404', async () => {
  await withServer({}, async (base, { manualOverride }) => {
    for (const action of ['pause', 'resume']) {
      const res = await fetch(`${base}/api/roster/${encodeURIComponent('nobody@s.whatsapp.net')}/${action}`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: '{}',
      });
      assert.equal(res.status, 404);
    }
    assert.deepEqual(manualOverride.calls, []);
  });
});

test('POST /api/roster/:contactId/unblock|reset-strikes still works for a contact that is no longer monitored', async () => {
  await withServer({}, async (base, { manualOverride }) => {
    for (const action of ['unblock', 'reset-strikes']) {
      const res = await fetch(`${base}/api/roster/${encodeURIComponent('nobody@s.whatsapp.net')}/${action}`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: '{}',
      });
      assert.equal(res.status, 200);
    }
    assert.deepEqual(manualOverride.calls, [
      ['nobody@s.whatsapp.net', 'unblock'],
      ['nobody@s.whatsapp.net', 'reset-strikes'],
    ]);
  });
});

function postBlock(base, contactId, body) {
  return fetch(`${base}/api/roster/${encodeURIComponent(contactId)}/block`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(body),
  });
}

test('POST /api/roster/:contactId/block takes an end date or null, for a contact that is not monitored too', async () => {
  await withServer({}, async (base, { manualOverride }) => {
    const unblockAt = Date.now() + 60_000;
    assert.equal((await postBlock(base, 'nobody@s.whatsapp.net', { unblockAt })).status, 200);
    assert.equal((await postBlock(base, 'nobody@s.whatsapp.net', { unblockAt: null })).status, 200);
    assert.deepEqual(manualOverride.calls, [
      ['nobody@s.whatsapp.net', 'block', unblockAt],
      ['nobody@s.whatsapp.net', 'block', null],
    ]);
  });
});

test('POST /api/roster/:contactId/block rejects a missing, past or malformed end date and never blocks', async () => {
  await withServer({}, async (base, { manualOverride }) => {
    for (const body of [{}, { unblockAt: Date.now() - 1 }, { unblockAt: '1 day' }, { unblockAt: 9e15 }, []]) {
      assert.equal((await postBlock(base, 'alice@s.whatsapp.net', body)).status, 400);
    }
    assert.deepEqual(manualOverride.calls, []);
  });
});

test('POST /api/roster/:contactId/block refuses groups and the own account', async () => {
  await withServer({ getSelfId: () => 'me@s.whatsapp.net' }, async (base, { manualOverride }) => {
    for (const contactId of ['123@g.us', 'me@s.whatsapp.net']) {
      assert.equal((await postBlock(base, contactId, { unblockAt: null })).status, 400);
    }
    assert.deepEqual(manualOverride.calls, []);
  });
});

test('POST /api/roster/:contactId/block reports a refusal from WhatsApp as an error', async () => {
  await withServer({}, async (base) => {
    const res = await postBlock(base, 'refused@s.whatsapp.net', { unblockAt: null });
    assert.equal(res.status, 500);
    assert.deepEqual(await res.json(), { error: 'not connected' });
  });
});

test('POST /api/roster/:contactId/escalation toggles the flag', async () => {
  const monitoredContacts = makeMonitoredContacts([{ contactId: 'alice@s.whatsapp.net', escalationEnabled: true, addedAt: 1 }]);
  await withServer({ monitoredContacts }, async (base) => {
    const res = await fetch(`${base}/api/roster/${encodeURIComponent('alice@s.whatsapp.net')}/escalation`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ enabled: false }),
    });
    assert.equal(res.status, 200);
    assert.equal(monitoredContacts.list()[0].escalationEnabled, false);
  });
});

test('POST /api/roster/:contactId/escalation rejects a non-boolean enabled', async () => {
  await withServer({}, async (base) => {
    const res = await fetch(`${base}/api/roster/${encodeURIComponent('alice@s.whatsapp.net')}/escalation`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ enabled: 'yes' }),
    });
    assert.equal(res.status, 400);
  });
});

test('POST /api/roster/:contactId/escalation on an unmonitored contact returns 404', async () => {
  await withServer({}, async (base) => {
    const res = await fetch(`${base}/api/roster/${encodeURIComponent('nobody@s.whatsapp.net')}/escalation`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ enabled: false }),
    });
    assert.equal(res.status, 404);
  });
});

test('POST /api/roster/:contactId/context sets and clears a contact\'s moderation context', async () => {
  const monitoredContacts = makeMonitoredContacts([{ contactId: 'alice@s.whatsapp.net', escalationEnabled: true, addedAt: 1 }]);
  await withServer({ monitoredContacts }, async (base) => {
    const set = await fetch(`${base}/api/roster/${encodeURIComponent('alice@s.whatsapp.net')}/context`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ context: 'This is my landlord.' }),
    });
    assert.equal(set.status, 200);
    assert.deepEqual(await set.json(), { context: 'This is my landlord.' });
    assert.equal(monitoredContacts.get('alice@s.whatsapp.net').context, 'This is my landlord.');

    const clear = await fetch(`${base}/api/roster/${encodeURIComponent('alice@s.whatsapp.net')}/context`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ context: '' }),
    });
    assert.equal(clear.status, 200);
    assert.deepEqual(await clear.json(), { context: null });
    assert.equal(monitoredContacts.get('alice@s.whatsapp.net').context, null);
  });
});

test('POST /api/roster/:contactId/about saves who the contact is, within its limit', async () => {
  const monitoredContacts = makeMonitoredContacts([{ contactId: 'alice@s.whatsapp.net', escalationEnabled: true, addedAt: 1 }]);
  await withServer({ monitoredContacts }, async (base) => {
    const post = (contactId: string, body: object) =>
      fetch(`${base}/api/roster/${encodeURIComponent(contactId)}/about`, { method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(body) });

    const saved = await post('alice@s.whatsapp.net', { about: 'My landlord.' });
    assert.deepEqual(await saved.json(), { about: 'My landlord.' });
    assert.equal(monitoredContacts.get('alice@s.whatsapp.net').context, null);

    assert.equal((await post('alice@s.whatsapp.net', { about: 'x'.repeat(2001) })).status, 400);
    assert.equal((await post('alice@s.whatsapp.net', { context: 'wrong field' })).status, 400);
    assert.equal((await post('nobody@s.whatsapp.net', { about: 'hi' })).status, 404);
    assert.equal(monitoredContacts.get('alice@s.whatsapp.net').about, 'My landlord.');
  });
});

test('POST /api/roster/:contactId/context rejects a non-string context', async () => {
  await withServer({}, async (base) => {
    const res = await fetch(`${base}/api/roster/${encodeURIComponent('alice@s.whatsapp.net')}/context`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ context: 42 }),
    });
    assert.equal(res.status, 400);
  });
});

test('POST /api/roster/:contactId/context on an unmonitored contact returns 404', async () => {
  await withServer({}, async (base) => {
    const res = await fetch(`${base}/api/roster/${encodeURIComponent('nobody@s.whatsapp.net')}/context`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ context: 'hi' }),
    });
    assert.equal(res.status, 404);
  });
});

test('POST /api/roster/:contactId/call-nuisance-threshold sets and clears a per-contact override', async () => {
  const monitoredContacts = makeMonitoredContacts([{ contactId: 'alice@s.whatsapp.net', escalationEnabled: true, addedAt: 1 }]);
  await withServer({ monitoredContacts }, async (base) => {
    const set = await fetch(`${base}/api/roster/${encodeURIComponent('alice@s.whatsapp.net')}/call-nuisance-threshold`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ threshold: 1 }),
    });
    assert.equal(set.status, 200);
    assert.deepEqual(await set.json(), { callNuisance: { unansweredCount: 0, strikeCount: 0, threshold: 2, thresholdOverride: 1 } });
    assert.equal(monitoredContacts.get('alice@s.whatsapp.net').callNuisanceThreshold, 1);

    const clear = await fetch(`${base}/api/roster/${encodeURIComponent('alice@s.whatsapp.net')}/call-nuisance-threshold`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ threshold: null }),
    });
    assert.equal(clear.status, 200);
    assert.deepEqual(await clear.json(), { callNuisance: { unansweredCount: 0, strikeCount: 0, threshold: 2, thresholdOverride: null } });
    assert.equal(monitoredContacts.get('alice@s.whatsapp.net').callNuisanceThreshold, null);
  });
});

test('POST /api/roster/:contactId/call-nuisance-threshold rejects a negative or non-integer threshold', async () => {
  const monitoredContacts = makeMonitoredContacts([{ contactId: 'alice@s.whatsapp.net', escalationEnabled: true, addedAt: 1 }]);
  await withServer({ monitoredContacts }, async (base) => {
    for (const threshold of [-1, 1.5, 'two']) {
      const res = await fetch(`${base}/api/roster/${encodeURIComponent('alice@s.whatsapp.net')}/call-nuisance-threshold`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ threshold }),
      });
      assert.equal(res.status, 400);
    }
  });
});

test('POST /api/roster/:contactId/call-nuisance-threshold on an unmonitored contact returns 404', async () => {
  await withServer({}, async (base) => {
    const res = await fetch(`${base}/api/roster/${encodeURIComponent('nobody@s.whatsapp.net')}/call-nuisance-threshold`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ threshold: 1 }),
    });
    assert.equal(res.status, 404);
  });
});

test('GET /api/policy returns the current policy text', async () => {
  await withServer({}, async (base) => {
    const res = await fetch(`${base}/api/policy`, { headers: authHeaders() });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { text: getPolicyText() });
  });
});

test('POST /api/policy sets the policy text', async () => {
  await withServer({}, async (base) => {
    const res = await fetch(`${base}/api/policy`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ text: 'Flag anything hostile.' }),
    });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { text: 'Flag anything hostile.' });
    assert.equal(getPolicyText(), 'Flag anything hostile.');
  });
});

test('POST /api/policy rejects empty/whitespace-only text', async () => {
  await withServer({}, async (base) => {
    const res = await fetch(`${base}/api/policy`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ text: '   ' }),
    });
    assert.equal(res.status, 400);
  });
});

test('GET /api/settings lists every tunable with its current value and default', async () => {
  await withServer({}, async (base) => {
    const res = await fetch(`${base}/api/settings`, { headers: authHeaders() });
    assert.equal(res.status, 200);
    const settings = await res.json();
    const threshold = settings.find((s) => s.key === 'STRIKE_THRESHOLD');
    assert.equal(threshold.value, getRawSetting('STRIKE_THRESHOLD'));
    assert.equal(threshold.default, '3');
  });
});

test('POST /api/settings/:key persists a valid value', async () => {
  await withServer({}, async (base) => {
    const res = await fetch(`${base}/api/settings/${encodeURIComponent('STRIKE_THRESHOLD')}`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ value: '5' }),
    });
    assert.equal(res.status, 200);
    assert.equal(getRawSetting('STRIKE_THRESHOLD'), '5');
  });
});

test('POST /api/settings/:key rejects an unknown key', async () => {
  await withServer({}, async (base) => {
    const res = await fetch(`${base}/api/settings/${encodeURIComponent('NOT_A_REAL_SETTING')}`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ value: '1' }),
    });
    assert.equal(res.status, 400);
  });
});

test('POST /api/settings/:key rejects a value that fails manifest validation', async () => {
  await withServer({}, async (base) => {
    const res = await fetch(`${base}/api/settings/${encodeURIComponent('BUFFER_WINDOW_MS')}`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ value: 'soon' }),
    });
    assert.equal(res.status, 400);
  });
});

test('POST /api/llm/model-chain saves the models in order, and refuses anything but a list of names', async () => {
  await withServer({}, async (base) => {
    const save = (models) =>
      fetch(`${base}/api/llm/model-chain`, { method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ models }) });
    assert.equal((await save(['gpt-oss-120b', 'auto'])).status, 200);
    assert.equal(getRawSetting('LLM_MODEL'), 'gpt-oss-120b');
    assert.equal(getRawSetting('LLM_BACKUP_MODELS'), 'auto');
    assert.equal((await save('auto')).status, 400);
    assert.equal((await save([1])).status, 400);
    assert.equal((await save(['a,b'])).status, 400);
    assert.equal(getRawSetting('LLM_MODEL'), 'gpt-oss-120b');
  });
});

test('a malformed percent-encoded path segment returns 400, not a 500', async () => {
  await withServer({}, async (base) => {
    const res = await fetch(`${base}/api/roster/%E0%A4%A/pause`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: '{}',
    });
    assert.equal(res.status, 400);
  });
});

test('an unknown nested route returns 404', async () => {
  await withServer({}, async (base) => {
    const res = await fetch(`${base}/api/roster/x/nonsense`, { method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }) });
    assert.equal(res.status, 404);
  });
});

test('an unknown top-level route returns 404', async () => {
  await withServer({}, async (base) => {
    const res = await fetch(`${base}/nope`, { headers: authHeaders() });
    assert.equal(res.status, 404);
  });
});

test('close() resolves promptly even with a request in flight', async () => {
  let releaseCommand;
  const held = new Promise((resolve) => (releaseCommand = resolve));
  const manualOverride = {
    isPaused: () => false,
    getOverview: () => () => ({ strikeCount: 0, block: null }),
    getStatus: () => ({ paused: false, strikeCount: 0, block: null, callNuisance: { unansweredCount: 0, strikeCount: 0, threshold: 2 } }),
    runCommand: async () => {
      await held;
      return 'done';
    },
  };
  const server = createControlServer({
    merging: makeMerging(),
    manualOverride,
    contactDirectory: makeContactDirectory(),
    monitoredContacts: makeMonitoredContacts([{ contactId: 'alice@s.whatsapp.net', escalationEnabled: true, addedAt: 1 }]),
    auditLog: makeAuditLog(),
    blocks: makeBlocks(),
    allowedLogin: ALLOWED,
    getSelfId: () => null,
    allowSelf: false,
  });
  const port = await server.listen(0);

  const inFlight = fetch(`http://127.0.0.1:${port}/api/roster/${encodeURIComponent('alice@s.whatsapp.net')}/pause`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: '{}',
  }).catch(() => {});

  await new Promise((resolve) => setTimeout(resolve, 50));

  const start = Date.now();
  await server.close();
  assert.ok(Date.now() - start < 1000, 'close() should not wait for the in-flight request to finish');

  releaseCommand();
  await inFlight;
});

test('getControlAppUrl() returns loopback when a Tailscale login is configured', () => {
  assert.equal(getControlAppUrl(4756, ALLOWED), 'http://127.0.0.1:4756');
});

test('getControlAppUrl() returns a reachable IPv4 address when open to the network', () => {
  const url = getControlAppUrl(4756, undefined);
  assert.match(url, /^http:\/\/\d{1,3}(\.\d{1,3}){3}:4756$/);
});

test('GET /api/ollama/models lists the installed models', async () => {
  const listModels = async () => ({ ok: true, models: [{ name: 'llama3.2:3b', sizeBytes: 2019393189 }] });
  await withServer({ listModels }, async (base) => {
    const res = await fetch(`${base}/api/ollama/models`, { headers: authHeaders() });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { models: [{ name: 'llama3.2:3b', sizeBytes: 2019393189 }] });
  });
});

test('GET /api/llm/models lists the models of the API, not those of Ollama', async () => {
  const listModels = async (provider) => ({ ok: true, models: [{ name: provider, sizeBytes: null }] });
  await withServer({ listModels }, async (base) => {
    const namesAt = async (path) => (await (await fetch(`${base}${path}`, { headers: authHeaders() })).json()).models.map((model) => model.name);
    assert.deepEqual(await namesAt('/api/llm/models'), ['openai']);
    assert.deepEqual(await namesAt('/api/ollama/models'), ['ollama']);
  });
});

test('GET /api/ollama/models answers 502 when Ollama is unreachable', async () => {
  const listModels = async () => ({ ok: false, error: 'fetch failed' });
  await withServer({ listModels }, async (base) => {
    const res = await fetch(`${base}/api/ollama/models`, { headers: authHeaders() });
    assert.equal(res.status, 502);
    assert.deepEqual(await res.json(), { error: 'fetch failed' });
  });
});

function postFeedback(base, body, id = 4) {
  return fetch(`${base}/api/audit-log/${id}/feedback`, { method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(body) });
}

test('GET /api/audit-log attaches the feedback given on an entry', async () => {
  const auditLog = makeAuditLog([{ id: 4, contact_id: 'alice@s.whatsapp.net', direction: 'them', message: 'x', classification_ok: 1, flagged: 1, category: 'c', reason: 'r', error: null, action: 'delete+warn', created_at: 200 }]);

  await withServer({ auditLog }, async (base) => {
    const body = await (await fetch(`${base}/api/audit-log`, { headers: authHeaders() })).json();
    assert.deepEqual(body.entries[0].feedback, FEEDBACK_VIEW);
  });
});

test('POST /api/audit-log/:id/feedback records the feedback and returns what it undid', async () => {
  const feedback = makeFeedback();

  await withServer({ feedback }, async (base) => {
    const res = await postFeedback(base, { kind: 'false_positive', note: ' was joking ' });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { feedback: FEEDBACK_VIEW });
    assert.deepEqual(feedback.given, [{ auditLogId: 4, kind: 'false_positive', note: 'was joking' }]);
  });
});

test('POST /api/audit-log/:id/feedback rejects a bad id, an unknown kind and an over-long note', async () => {
  const feedback = makeFeedback();

  await withServer({ feedback }, async (base) => {
    assert.equal((await postFeedback(base, { kind: 'false_positive' }, 'x')).status, 400);
    assert.equal((await postFeedback(base, { kind: 'wrong' })).status, 400);
    assert.equal((await postFeedback(base, { kind: 'false_negative', note: 'x'.repeat(501) })).status, 400);
    assert.deepEqual(feedback.given, []);
  });
});

test('DELETE /api/audit-log/:id/feedback takes the feedback back', async () => {
  const feedback = makeFeedback();

  await withServer({ feedback }, async (base) => {
    const res = await fetch(`${base}/api/audit-log/4/feedback`, { method: 'DELETE', headers: authHeaders() });
    assert.equal(res.status, 200);
    assert.deepEqual(feedback.removed, [4]);
  });
});

test('feedback refusals map to 404, 409 and 422', async () => {
  const statuses = { 'not-found': 404, 'already-marked': 409, ineligible: 422 };

  for (const [reason, status] of Object.entries(statuses)) {
    await withServer({ feedback: makeFeedback({ ok: false, reason, error: reason }) }, async (base) => {
      assert.equal((await postFeedback(base, { kind: 'false_positive' })).status, status);
      assert.equal((await fetch(`${base}/api/audit-log/4/feedback`, { method: 'DELETE', headers: authHeaders() })).status, status);
    });
  }
});

function ruleSuggestionRequest(base, method, body) {
  return fetch(`${base}/api/rules/suggestion`, { method, headers: authHeaders({ 'Content-Type': 'application/json' }), body: body && JSON.stringify(body) });
}

test('/api/rules/suggestion starts, shows and dismisses a suggestion', async () => {
  const ruleSuggestions = makeRuleSuggestions();
  await withServer({ ruleSuggestions }, async (base) => {
    assert.deepEqual(await (await ruleSuggestionRequest(base, 'GET')).json(), { apiHost: null, estimate: null, suggestion: null });

    const running = { apiHost: null, estimate: null, suggestion: { scope: 'global', status: 'running', rated: 0, others: 0, rule: null, test: null } };
    assert.deepEqual(await (await ruleSuggestionRequest(base, 'POST', { scope: 'global' })).json(), running);
    assert.deepEqual(await (await ruleSuggestionRequest(base, 'GET')).json(), running);

    assert.deepEqual(await (await ruleSuggestionRequest(base, 'DELETE')).json(), { apiHost: null, estimate: null, suggestion: null });
  });
  assert.deepEqual(ruleSuggestions.started, ['global']);
});

test('POST /api/rules/suggestion rejects a missing scope, and a second suggestion while one is running', async () => {
  await withServer({}, async (base) => assert.equal((await ruleSuggestionRequest(base, 'POST', {})).status, 400));
  await withServer({ ruleSuggestions: makeRuleSuggestions({ busy: true }) }, async (base) => assert.equal((await ruleSuggestionRequest(base, 'POST', { scope: 'global' })).status, 409));
});

test('GET /api/audit-log says which entries have a trace, and /trace returns it', async () => {
  const row = { contact_id: 'alice@s.whatsapp.net', direction: 'them', message: 'x', classification_ok: 1, flagged: 1, category: 'c', reason: 'r', error: null, action: 'delete', created_at: 200 };
  const exchanges = [{ purpose: 'verdict', backend: 'ollama', request: { model: 'm' }, reply: '{}', reasoning: null, answeredBy: 'm', error: null, durationMs: 5 }];
  const traces = { withTrace: () => new Set([4]), get: (id) => (id === 4 ? exchanges : null) };

  await withServer({ auditLog: makeAuditLog([{ ...row, id: 5 }, { ...row, id: 4 }]), traces }, async (base) => {
    const { entries } = await (await fetch(`${base}/api/audit-log`, { headers: authHeaders() })).json();
    assert.deepEqual(entries.map(({ id, hasTrace }) => [id, hasTrace]), [[5, false], [4, true]]);

    const found = await fetch(`${base}/api/audit-log/4/trace`, { headers: authHeaders() });
    assert.deepEqual(await found.json(), { exchanges });
    for (const id of ['5', 'x']) {
      assert.equal((await fetch(`${base}/api/audit-log/${id}/trace`, { headers: authHeaders() })).status, 404);
    }
    assert.equal((await fetch(`${base}/api/audit-log/4/trace`)).status, 403);
  });
});

const MERGED = { 'second@s.whatsapp.net': 'first@s.whatsapp.net' };

function postNumbers(base, contactId, action, other) {
  return fetch(`${base}/api/contacts/${encodeURIComponent(contactId)}/${action}`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ contactId: other }),
  });
}

test('GET /api/contacts lists a merged contact once, with its numbers and latest activity', async () => {
  const contactDirectory = makeContactDirectory([
    { id: 'first@s.whatsapp.net', name: 'Alice', lastMessageAt: 1 },
    { id: 'second@s.whatsapp.net', name: 'Alice', lastMessageAt: 5 },
    { id: 'bob@s.whatsapp.net', name: 'Bob', lastMessageAt: null },
  ]);
  await withServer({ contactDirectory, merging: makeMerging(MERGED) }, async (base) => {
    const contacts = await (await fetch(`${base}/api/contacts`, { headers: authHeaders() })).json();
    assert.deepEqual(
      contacts.map(({ id, numbers, lastMessageAt }) => ({ id, numbers, lastMessageAt })),
      [
        { id: 'first@s.whatsapp.net', numbers: ['first@s.whatsapp.net', 'second@s.whatsapp.net'], lastMessageAt: 5 },
        { id: 'bob@s.whatsapp.net', numbers: ['bob@s.whatsapp.net'], lastMessageAt: null },
      ],
    );
  });
});

test('a merged number stands for its person in roster actions and the audit log', async () => {
  await withServer({ merging: makeMerging(MERGED) }, async (base, { manualOverride, auditLog }) => {
    await postBlock(base, 'second@s.whatsapp.net', { unblockAt: null });
    assert.deepEqual(manualOverride.calls, [['first@s.whatsapp.net', 'block', null]]);
    await fetch(`${base}/api/audit-log?contactId=${encodeURIComponent('second@s.whatsapp.net')}`, { headers: authHeaders() });
    assert.equal(auditLog.calls[0].contactId, 'first@s.whatsapp.net');
  });
});

test('POST /api/contacts/:id/merge and separate pass the numbers on and report a refusal', async () => {
  const merging = makeMerging(MERGED);
  await withServer({ merging }, async (base) => {
    assert.equal((await postNumbers(base, 'second@s.whatsapp.net', 'merge', 'bob@s.whatsapp.net')).status, 200);
    assert.equal((await postNumbers(base, 'first@s.whatsapp.net', 'separate', 'second@s.whatsapp.net')).status, 200);
    assert.deepEqual(merging.calls, [
      ['merge', 'first@s.whatsapp.net', 'bob@s.whatsapp.net'],
      ['separate', 'second@s.whatsapp.net'],
    ]);
    const failed = await postNumbers(base, 'first@s.whatsapp.net', 'merge', 'refused@s.whatsapp.net');
    assert.equal(failed.status, 500);
    assert.deepEqual(await failed.json(), { error: 'not connected' });
  });
});

test('merging refuses groups, the own account and a number of someone else', async () => {
  const merging = makeMerging(MERGED);
  await withServer({ merging, getSelfId: () => 'me@s.whatsapp.net' }, async (base) => {
    assert.equal((await postNumbers(base, 'first@s.whatsapp.net', 'merge', '123@g.us')).status, 400);
    assert.equal((await postNumbers(base, 'first@s.whatsapp.net', 'merge', undefined)).status, 400);
    assert.equal((await postNumbers(base, 'first@s.whatsapp.net', 'merge', 'me@s.whatsapp.net')).status, 400);
    assert.equal((await postNumbers(base, 'me@s.whatsapp.net', 'merge', 'first@s.whatsapp.net')).status, 400);
    assert.equal((await postNumbers(base, 'bob@s.whatsapp.net', 'separate', 'second@s.whatsapp.net')).status, 409);
    assert.deepEqual(merging.calls, []);
  });
});
