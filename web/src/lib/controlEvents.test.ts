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

const unsubscribers: (() => void)[] = [];

function subscribe(handlers: Parameters<typeof subscribeControlEvents>[0]) {
  const unsubscribe = subscribeControlEvents(handlers);
  unsubscribers.push(unsubscribe);
  return unsubscribe;
}

afterEach(() => {
  for (const unsubscribe of unsubscribers.splice(0)) unsubscribe();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('the first connection announces nothing, since everything was just fetched', () => {
  const onTopic = vi.fn();
  subscribe({ onTopic });
  FakeEventSource.instances[0].onopen?.();
  expect(onTopic).not.toHaveBeenCalled();
});

test('a reconnection announces every topic once', () => {
  const onTopic = vi.fn();
  subscribe({ onTopic });
  const [source] = FakeEventSource.instances;
  source.onerror?.();
  source.onopen?.();
  source.onopen?.();
  expect(onTopic.mock.calls.flat().sort()).toEqual(['audit-log', 'contacts', 'policy', 'roster', 'rule-suggestion', 'settings', 'whatsapp']);
});

test('a stream the browser gave up on is reopened, one it is retrying is left alone', () => {
  subscribe({ onTopic: vi.fn() });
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
  const unsubscribe = subscribe({ onTopic: vi.fn() });
  const [source] = FakeEventSource.instances;
  source.readyState = CLOSED;
  source.onerror?.();
  unsubscribe();
  vi.runAllTimers();
  expect(FakeEventSource.instances).toHaveLength(1);
});

test('all subscribers share one stream, which closes with the last of them', () => {
  const first = vi.fn();
  const second = vi.fn();
  const unsubscribeFirst = subscribe({ onTopic: first });
  const unsubscribeSecond = subscribe({ onTopic: second });
  expect(FakeEventSource.instances).toHaveLength(1);
  const [source] = FakeEventSource.instances;
  source.onmessage?.({ data: 'roster' });
  expect(first).toHaveBeenCalledWith('roster');
  expect(second).toHaveBeenCalledWith('roster');
  unsubscribeFirst();
  unsubscribeFirst();
  expect(source.readyState).toBe(CONNECTING);
  unsubscribeSecond();
  expect(source.readyState).toBe(CLOSED);
  subscribe({ onTopic: vi.fn() });
  expect(FakeEventSource.instances).toHaveLength(2);
});

test('a late subscriber learns that the stream is already live', () => {
  subscribe({ onTopic: vi.fn() });
  FakeEventSource.instances[0].onopen?.();
  const onLiveChange = vi.fn();
  subscribe({ onTopic: vi.fn(), onLiveChange });
  expect(onLiveChange).toHaveBeenCalledExactlyOnceWith(true);
});
