import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { requestNotificationPermission } from './notificationPermission';

const requestPermission = vi.fn(async () => 'granted');

function stubActivation(isActive: boolean | undefined): void {
  Object.defineProperty(navigator, 'userActivation', { configurable: true, value: isActive === undefined ? undefined : { isActive } });
}

beforeEach(() => {
  vi.useFakeTimers();
  requestPermission.mockClear();
  vi.stubGlobal('Notification', { requestPermission });
});

afterEach(() => {
  Reflect.deleteProperty(navigator, 'userActivation');
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test.each([true, undefined])('asks at once, before any await (activation: %s)', (isActive) => {
  stubActivation(isActive);
  void requestNotificationPermission();
  expect(requestPermission).toHaveBeenCalledOnce();
});

test('waits for the click when the press does not count as a tap yet', async () => {
  stubActivation(false);
  const answer = requestNotificationPermission();
  expect(requestPermission).not.toHaveBeenCalled();
  window.dispatchEvent(new Event('click'));
  expect(requestPermission).toHaveBeenCalledOnce();
  expect(await answer).toBe('granted');
  vi.runAllTimers();
  expect(requestPermission).toHaveBeenCalledOnce();
});

test('asks anyway when no click follows, so the switch is never left waiting', async () => {
  stubActivation(false);
  const answer = requestNotificationPermission();
  vi.runAllTimers();
  expect(await answer).toBe('granted');
});
