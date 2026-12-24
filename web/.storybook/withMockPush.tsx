import { useEffect, type ReactNode } from 'react';
import type { Decorator } from '@storybook/react-vite';
import type { MockRoute } from './withMockApi';

const PUBLIC_KEY = 'BAAA';

export const PUSH_ROUTES: MockRoute[] = [
  { match: '/api/push/key', body: { publicKey: PUBLIC_KEY } },
  { method: 'POST', match: '/api/push/subscribe', body: { subscribed: true } },
  { method: 'POST', match: '/api/push/unsubscribe', body: { subscribed: false } },
];

function createPushManager(subscribedAtFirst: boolean): PushManager {
  const fakeSubscription = {
    endpoint: 'https://push.example/device',
    options: {},
    toJSON: () => ({ endpoint: 'https://push.example/device', keys: { p256dh: 'key', auth: 'secret' } }),
    unsubscribe: async () => {
      current = null;
      return true;
    },
  };
  let current: typeof fakeSubscription | null = subscribedAtFirst ? fakeSubscription : null;
  return {
    getSubscription: async () => current,
    subscribe: async () => (current = fakeSubscription),
  } as unknown as PushManager;
}

type PushMock = { registration: object; Notification: object };

function createPushMock(subscribed: boolean): PushMock {
  let permission: NotificationPermission = subscribed ? 'granted' : 'default';
  return {
    registration: { active: {}, pushManager: createPushManager(subscribed) },
    Notification: {
      get permission() {
        return permission;
      },
      requestPermission: async () => (permission = 'granted'),
    },
  };
}

let realNotification: typeof Notification | undefined;

function installPushMock(mock: PushMock): void {
  // Missing when Storybook is opened at a plain LAN address.
  if (!('serviceWorker' in navigator)) return;
  realNotification ??= window.Notification;
  window.Notification = mock.Notification as typeof Notification;
  Object.defineProperty(navigator.serviceWorker, 'getRegistration', { configurable: true, value: async () => mock.registration });
}

function restorePush(): void {
  if (!('serviceWorker' in navigator)) return;
  if (realNotification) window.Notification = realNotification;
  Reflect.deleteProperty(navigator.serviceWorker, 'getRegistration');
}

function MockPushCleanup({ children }: { children: ReactNode }) {
  useEffect(() => restorePush, []);
  return <>{children}</>;
}

// Storybook registers no service worker, which hides the "Alerts on this device" row. This stands in for one, and grants the permission without a prompt.
export function withMockPush({ subscribed = false } = {}): Decorator {
  const mock = createPushMock(subscribed);
  return (Story) => {
    installPushMock(mock);
    return (
      <MockPushCleanup>
        <Story />
      </MockPushCleanup>
    );
  };
}
