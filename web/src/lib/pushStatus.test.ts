import { expect, test } from 'vitest';
import { isAppleMobile, pushStatus, type PushEnvironment, type PushStatus } from './pushStatus';

const READY: PushEnvironment = {
  secureContext: true,
  serviceWorkerOffered: true,
  registered: true,
  pushOffered: true,
  appleMobile: false,
  installed: false,
  permission: 'granted',
  subscribed: true,
};
const NO_PUSH = { pushOffered: false, permission: 'default', subscribed: false } as const;

const CASES: [string, Partial<PushEnvironment>, PushStatus][] = [
  ['subscribed', {}, 'on'],
  ['allowed but not subscribed', { subscribed: false }, 'off'],
  ['never asked', { permission: 'default', subscribed: false }, 'off'],
  ['permission withdrawn while a subscription lingers', { permission: 'default' }, 'off'],
  ['blocked', { permission: 'denied' }, 'denied'],
  ['plain HTTP', { ...NO_PUSH, secureContext: false, serviceWorkerOffered: false, registered: false }, 'insecure'],
  ['iPhone over plain HTTP', { ...NO_PUSH, secureContext: false, serviceWorkerOffered: false, registered: false, appleMobile: true }, 'insecure'],
  ['a browser without service workers', { ...NO_PUSH, serviceWorkerOffered: false, registered: false }, 'unsupported'],
  ['a browser without push', NO_PUSH, 'unsupported'],
  ['iPhone browser', { ...NO_PUSH, appleMobile: true }, 'needs-home-screen'],
  ['installed on an iPhone too old for push', { ...NO_PUSH, appleMobile: true, installed: true }, 'unsupported'],
  ['installed on an iPhone', { appleMobile: true, installed: true }, 'on'],
  ['no worker registered', { registered: false, permission: 'default', subscribed: false }, 'hidden'],
  ['no worker registered, on an iPhone', { ...NO_PUSH, registered: false, appleMobile: true }, 'hidden'],
];

test.each(CASES)('%s', (_name, env, expected) => {
  expect(pushStatus({ ...READY, ...env })).toBe(expected);
});

test('recognises an iPad that calls itself a Macintosh', () => {
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)';
  expect(isAppleMobile(mac, 5)).toBe(true);
  expect(isAppleMobile(mac, 0)).toBe(false);
  expect(isAppleMobile('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5)).toBe(true);
  expect(isAppleMobile('Mozilla/5.0 (Linux; Android 15)', 5)).toBe(false);
});
