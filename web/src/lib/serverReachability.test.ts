import { afterEach, expect, test, vi } from 'vitest';
import { isTailnetHost, probeServer } from './serverReachability';

const TAILNET_HOST = 'app.example.ts.net';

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

function stubPage(hostname: string, onLine: boolean) {
  vi.stubGlobal('location', { hostname });
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(onLine);
}

function stubUnreachableServer({ internet }: { internet: boolean }) {
  const fetchMock = vi.fn(async (url: string) => {
    if (internet && url.startsWith('https://')) return new Response(null, { status: 204 });
    throw new TypeError('Failed to fetch');
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

test('no answer is blamed on the route while the browser reports a network, without asking anyone else', async () => {
  stubPage(TAILNET_HOST, true);
  const fetchMock = stubUnreachableServer({ internet: true });
  expect(await probeServer()).toEqual({ ok: false, reason: 'no-route' });
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test('on a tailnet address, a browser that wrongly reports no network is not believed', async () => {
  stubPage(TAILNET_HOST, false);
  stubUnreachableServer({ internet: true });
  expect(await probeServer()).toEqual({ ok: false, reason: 'no-route' });
});

test('on a tailnet address, the device is offline when the internet is out of reach too', async () => {
  stubPage(TAILNET_HOST, false);
  stubUnreachableServer({ internet: false });
  expect(await probeServer()).toEqual({ ok: false, reason: 'device-offline' });
});

test('on a tailnet address, a check that runs out of time does not count as offline', async () => {
  stubPage(TAILNET_HOST, false);
  stubFetch(async () => Promise.reject(new DOMException('signal timed out', 'TimeoutError')));
  expect(await probeServer()).toEqual({ ok: false, reason: 'no-route' });
});

test('elsewhere the browser is believed, and no outside server is contacted', async () => {
  stubPage('192.168.1.20', false);
  const fetchMock = stubUnreachableServer({ internet: true });
  expect(await probeServer()).toEqual({ ok: false, reason: 'device-offline' });
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test('only a Tailscale address points at Tailscale', () => {
  expect(isTailnetHost(TAILNET_HOST)).toBe(true);
  expect(isTailnetHost('192.168.1.20')).toBe(false);
});
