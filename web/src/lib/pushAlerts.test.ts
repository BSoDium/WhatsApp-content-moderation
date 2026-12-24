import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { disablePush, enablePush, pushSyncSettled, readPushStatus, startPushSync } from './pushAlerts';

const SERVER_KEY = 'AQID';
const SERVER_KEY_BYTES = new Uint8Array([1, 2, 3]);
const OTHER_KEY_BYTES = new Uint8Array([9]);

let current: ReturnType<typeof fakeSubscription> | null;
let calls: string[];
let refusedPath: string | null;
let keyDelivery: Promise<void>;

function fakeSubscription(endpoint: string, key: Uint8Array<ArrayBuffer>) {
  return {
    endpoint,
    options: { applicationServerKey: key.buffer },
    toJSON: () => ({ endpoint, expirationTime: null, keys: { p256dh: 'p', auth: 'a' } }),
    unsubscribe: async () => {
      calls.push(`browser unsubscribe ${endpoint}`);
      current = null;
      return true;
    },
  };
}

const pushManager = {
  getSubscription: async () => current,
  subscribe: async ({ applicationServerKey }: { applicationServerKey: Uint8Array<ArrayBuffer> }) => {
    calls.push('browser subscribe');
    current = fakeSubscription('new', applicationServerKey);
    return current;
  },
};

beforeEach(() => {
  current = null;
  calls = [];
  refusedPath = null;
  keyDelivery = Promise.resolve();
  localStorage.clear();
  vi.stubGlobal('PushManager', class {});
  vi.stubGlobal('Notification', { permission: 'granted' });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('fetch', async (path: string, init?: RequestInit) => {
    calls.push([path, init?.body].filter(Boolean).join(' '));
    if (path === '/api/push/key') await keyDelivery;
    init?.signal?.throwIfAborted();
    if (path === refusedPath) return Response.json({ error: 'refused' }, { status: 502 });
    return Response.json(path === '/api/push/key' ? { publicKey: SERVER_KEY } : {});
  });
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { getRegistration: async () => ({ pushManager, active: {} }) } });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  Reflect.deleteProperty(navigator, 'serviceWorker');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const saved = (endpoint: string, confirm: boolean) => `/api/push/subscribe {"subscription":{"endpoint":"${endpoint}","keys":{"p256dh":"p","auth":"a"}},"confirm":${confirm}}`;

test('turning on subscribes and asks the server for a confirmation', async () => {
  await enablePush();
  expect(calls).toEqual(['/api/push/key', 'browser subscribe', saved('new', true)]);
  expect(await readPushStatus()).toBe('on');
});

test('a refusal by the server takes the browser subscription back', async () => {
  refusedPath = '/api/push/subscribe';
  await expect(enablePush()).rejects.toThrow('refused');
  expect(calls.at(-1)).toBe('browser unsubscribe new');
  expect(await readPushStatus()).toBe('off');
});

test('a subscription made with another key is replaced', async () => {
  current = fakeSubscription('old', OTHER_KEY_BYTES);
  await enablePush();
  expect(calls).toEqual(['/api/push/key', 'browser unsubscribe old', 'browser subscribe', saved('new', true)]);
});

test('turning off tells the server first, and stays on if that fails', async () => {
  current = fakeSubscription('old', SERVER_KEY_BYTES);
  refusedPath = '/api/push/unsubscribe';
  await expect(disablePush()).rejects.toThrow('refused');
  expect(await readPushStatus()).toBe('on');

  refusedPath = null;
  calls = [];
  await disablePush();
  expect(calls).toEqual(['/api/push/unsubscribe {"endpoint":"old"}', 'browser unsubscribe old']);
});

test('the sync on start sends a working subscription again, without a confirmation', async () => {
  current = fakeSubscription('old', SERVER_KEY_BYTES);
  startPushSync();
  await pushSyncSettled();
  expect(calls).toEqual(['/api/push/key', saved('old', false)]);
});

test('the sync on start leaves a device without alerts alone', async () => {
  startPushSync();
  await pushSyncSettled();
  expect(calls).toEqual([]);
});

test('a failed sync is only logged, and keeps the subscription', async () => {
  current = fakeSubscription('old', SERVER_KEY_BYTES);
  refusedPath = '/api/push/subscribe';
  startPushSync();
  await expect(pushSyncSettled()).resolves.toBeUndefined();
  expect(console.warn).toHaveBeenCalled();
  expect(await readPushStatus()).toBe('on');
});

test('the sync on start brings back a subscription the browser dropped, but not one that was turned off', async () => {
  await enablePush();
  current = null;
  calls = [];
  startPushSync();
  await pushSyncSettled();
  expect(calls).toEqual(['/api/push/key', 'browser subscribe', saved('new', false)]);

  await disablePush();
  calls = [];
  startPushSync();
  await pushSyncSettled();
  expect(calls).toEqual([]);
});

test('turning off during a slow sync stays off', async () => {
  current = fakeSubscription('old', SERVER_KEY_BYTES);
  let deliverKey = () => {};
  keyDelivery = new Promise((resolve) => (deliverKey = resolve));
  startPushSync();
  await vi.waitFor(() => expect(calls).toEqual(['/api/push/key']));
  const disabling = disablePush();
  deliverKey();
  await disabling;
  expect(calls).not.toContain('browser subscribe');
  expect(await readPushStatus()).toBe('off');
});
