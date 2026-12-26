import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { useJustChanged } from './useJustChanged';

const DURATION_MS = 500;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('it is true from the change itself, and a second change starts the time again', () => {
  const seen: boolean[] = [];
  function Probe({ value }: { value: boolean }) {
    seen.push(useJustChanged(value, DURATION_MS));
    return null;
  }
  const root = createRoot(document.createElement('div'));
  const show = (value: boolean) => act(() => root.render(<Probe value={value} />));
  const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

  show(false);
  expect(seen.at(-1)).toBe(false);
  seen.length = 0;
  show(true);
  expect(seen.at(-1)).toBe(true);
  wait(400);
  show(false);
  wait(400);
  expect(seen.at(-1)).toBe(true);
  wait(100);
  expect(seen.at(-1)).toBe(false);
  act(() => root.unmount());
});
