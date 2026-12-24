import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { renewSubscription } from './renewSubscription';

let calls: string[];
let refuse: boolean;

const pushManager = {
  getSubscription: async () => null,
  subscribe: async () => ({ endpoint: 'new', toJSON: () => ({ endpoint: 'new', keys: {} }) }),
} as unknown as PushManager;

beforeEach(() => {
  calls = [];
  refuse = false;
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.stubGlobal('fetch', async (path: string, init?: RequestInit) => {
    calls.push([path, init?.body].filter(Boolean).join(' '));
    return Response.json({ publicKey: 'AQID' }, { status: refuse ? 500 : 200 });
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test('saves the new subscription silently and drops the old one', async () => {
  await renewSubscription(pushManager, 'old');
  expect(calls).toEqual(['/api/push/key', '/api/push/subscribe {"subscription":{"endpoint":"new","keys":{}},"confirm":false}', '/api/push/unsubscribe {"endpoint":"old"}']);
});

test.each([undefined, 'new'])('removes nothing when the old endpoint is %s', async (oldEndpoint) => {
  await renewSubscription(pushManager, oldEndpoint);
  expect(calls.some((call) => call.includes('unsubscribe'))).toBe(false);
});

test('logs failures instead of throwing', async () => {
  refuse = true;
  await expect(renewSubscription(pushManager, 'old')).resolves.toBeUndefined();
  expect(console.warn).toHaveBeenCalledTimes(2);
});
