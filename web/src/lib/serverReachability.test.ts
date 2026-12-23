import { afterEach, expect, test, vi } from 'vitest';
import { isTailnetHost, probeServer } from './serverReachability';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function stubFetch(implementation: () => Promise<Response>) {
  vi.stubGlobal('fetch', vi.fn(implementation));
}

test('any answer from the app counts as reachable, a refusal included', async () => {
  stubFetch(async () => new Response(null, { status: 403 }));
  expect(await probeServer()).toEqual({ ok: true });
});

test('a gateway error means the proxy is up and the app is not', async () => {
  stubFetch(async () => new Response(null, { status: 502 }));
  expect(await probeServer()).toEqual({ ok: false, reason: 'server-down' });
});

test('no answer is blamed on the route, or on the device when it has no network', async () => {
  stubFetch(async () => Promise.reject(new TypeError('Failed to fetch')));
  expect(await probeServer()).toEqual({ ok: false, reason: 'no-route' });
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  expect(await probeServer()).toEqual({ ok: false, reason: 'device-offline' });
});

test('only a Tailscale address points at Tailscale', () => {
  expect(isTailnetHost('app.example.ts.net')).toBe(true);
  expect(isTailnetHost('192.168.1.20')).toBe(false);
});
