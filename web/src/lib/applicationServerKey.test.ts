import { expect, test } from 'vitest';
import { decodeServerKey, usesServerKey } from './applicationServerKey';

const KEY = new Uint8Array([251, 255, 190, 1]);

function subscriptionMadeWith(bytes: Uint8Array<ArrayBuffer> | null): PushSubscription {
  return { options: { applicationServerKey: bytes?.buffer ?? null } } as PushSubscription;
}

test('decodes base64url, unpadded', () => {
  expect([...decodeServerKey('-_--AQ')]).toEqual([...KEY]);
});

test('tells whether a subscription was made with the key', () => {
  expect(usesServerKey(subscriptionMadeWith(KEY.slice()), KEY)).toBe(true);
  expect(usesServerKey(subscriptionMadeWith(new Uint8Array([251, 255, 190, 2])), KEY)).toBe(false);
  expect(usesServerKey(subscriptionMadeWith(KEY.slice(0, 3)), KEY)).toBe(false);
});

test('keeps a subscription whose key the browser does not reveal', () => {
  expect(usesServerKey(subscriptionMadeWith(null), KEY)).toBe(true);
  expect(usesServerKey({} as PushSubscription, KEY)).toBe(true);
});
