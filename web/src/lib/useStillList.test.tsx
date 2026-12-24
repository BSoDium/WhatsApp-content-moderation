import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { useStillList } from './useStillList';

const SETTLE_MS = 500;

let root: Root;
let list: ReturnType<typeof useStillList<string>>;

function Probe({ data }: { data: string }) {
  list = useStillList(data, onToggle);
  return null;
}

const onToggle = vi.fn(async () => {});
const show = (data: string) => act(async () => root.render(<Probe data={data} />));

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.useFakeTimers();
  root = createRoot(document.createElement('div'));
  await show('first order');
});

afterEach(async () => {
  await act(async () => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('the list follows its data while no switch is in use', async () => {
  await show('second order');
  expect(list.still).toBe('second order');
});

test('the order stays put while a switch is held, and through the click after it', async () => {
  await act(async () => list.setHeld(true));
  await show('second order');
  expect(list.still).toBe('first order');
  await act(async () => list.setHeld(false));
  expect(list.still).toBe('first order');
  await act(async () => vi.advanceTimersByTime(SETTLE_MS));
  expect(list.still).toBe('second order');
});

test('a change is sent at once but only moves the row when the switch is at rest', async () => {
  await act(async () => void list.toggle('someone', true));
  expect(onToggle).toHaveBeenCalledWith('someone', true);
  await show('second order');
  expect(list.still).toBe('first order');
  await act(async () => vi.advanceTimersByTime(SETTLE_MS));
  expect(list.still).toBe('second order');
});
