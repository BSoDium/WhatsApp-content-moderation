import { expect, test } from 'vitest';
import { endDrag, moveGesture, startGesture } from './switchGesture';

const TRAVEL_PX = 17;

test('a finger that barely moves is still a press', () => {
  expect(moveGesture(startGesture(100, 0, false), 102, 10, TRAVEL_PX).dragging).toBe(false);
});

test('the thumb follows a drag and stops at the ends of the track', () => {
  const gesture = startGesture(100, 0, true);
  expect(moveGesture(gesture, 91.5, 50, TRAVEL_PX).position).toBeCloseTo(0.5);
  expect(moveGesture(gesture, 20, 50, TRAVEL_PX).position).toBe(0);
  expect(moveGesture(gesture, 180, 50, TRAVEL_PX).position).toBe(1);
});

test('a slow drag lands on the nearer side', () => {
  const pastHalf = moveGesture(moveGesture(startGesture(100, 0, false), 110, 500, TRAVEL_PX), 110, 1000, TRAVEL_PX);
  expect(endDrag(pastHalf, 110, 1000)).toBe(true);
  const beforeHalf = moveGesture(moveGesture(startGesture(100, 0, false), 106, 500, TRAVEL_PX), 106, 1000, TRAVEL_PX);
  expect(endDrag(beforeHalf, 106, 1000)).toBe(false);
});

test('a flick wins over where the thumb is', () => {
  const flicked = moveGesture(startGesture(100, 0, false), 106, 30, TRAVEL_PX);
  expect(flicked.position).toBeLessThan(0.5);
  expect(endDrag(flicked, 106, 30)).toBe(true);
});

test('dragging out and back leaves the switch as it was', () => {
  const out = moveGesture(startGesture(100, 0, true), 84, 200, TRAVEL_PX);
  const back = moveGesture(moveGesture(out, 100, 600, TRAVEL_PX), 100, 900, TRAVEL_PX);
  expect(endDrag(back, 100, 900)).toBe(true);
});
