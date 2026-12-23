import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { subscribeControlEvents } from './controlEvents';

const CONNECTING = 0;
const CLOSED = 2;

class FakeEventSource {
  static instances: FakeEventSource[] = [];
  readyState = CONNECTING;
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  constructor() {
    FakeEventSource.instances.push(this);
  }
  close() {
    this.readyState = CLOSED;
  }
}

beforeEach(() => {
  FakeEventSource.instances = [];
  vi.useFakeTimers();
  vi.stubGlobal('EventSource', FakeEventSource);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('the first connection announces nothing, since everything was just fetched', () => {
  const onTopic = vi.fn();
  subscribeControlEvents({ onTopic });
  FakeEventSource.instances[0].onopen?.();
  expect(onTopic).not.toHaveBeenCalled();
});

test('a reconnection announces every topic once', () => {
  const onTopic = vi.fn();
  subscribeControlEvents({ onTopic });
  const [source] = FakeEventSource.instances;
  source.onerror?.();
  source.onopen?.();
  source.onopen?.();
  expect(onTopic.mock.calls.flat().sort()).toEqual(['audit-log', 'contacts', 'policy', 'roster', 'settings']);
});

test('a stream the browser gave up on is reopened, one it is retrying is left alone', () => {
  subscribeControlEvents({ onTopic: vi.fn() });
  const [source] = FakeEventSource.instances;
  source.onerror?.();
  vi.runAllTimers();
  expect(FakeEventSource.instances).toHaveLength(1);
  source.readyState = CLOSED;
  source.onerror?.();
  vi.runAllTimers();
  expect(FakeEventSource.instances).toHaveLength(2);
});

test('unsubscribing cancels a pending reopen', () => {
  const unsubscribe = subscribeControlEvents({ onTopic: vi.fn() });
  const [source] = FakeEventSource.instances;
  source.readyState = CLOSED;
  source.onerror?.();
  unsubscribe();
  vi.runAllTimers();
  expect(FakeEventSource.instances).toHaveLength(1);
});
