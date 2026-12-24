// The kit's switch (`liquid-glass/controls/Switch.tsx`) decides between a press, a drag and a flick with these numbers but doesn't export them.
const DRAG_SLOP_PX = 3;
const FLICK_SPEED_PX_PER_MS = 0.11;
const FLICK_WINDOW_MS = 80;

interface TrailPoint {
  x: number;
  time: number;
}

export interface SwitchGesture {
  startX: number;
  startedOn: boolean;
  dragging: boolean;
  // Where the thumb is, from 0 (off) to 1 (on).
  position: number;
  trail: TrailPoint[];
}

export function startGesture(x: number, time: number, on: boolean): SwitchGesture {
  return { startX: x, startedOn: on, dragging: false, position: on ? 1 : 0, trail: [{ x, time }] };
}

export function moveGesture(gesture: SwitchGesture, x: number, time: number, travelPx: number): SwitchGesture {
  const trail = [...gesture.trail, { x, time }];
  while (trail.length > 2 && time - trail[0].time > FLICK_WINDOW_MS) trail.shift();
  const distance = x - gesture.startX;
  if (!gesture.dragging && Math.abs(distance) < DRAG_SLOP_PX) return { ...gesture, trail };
  const position = Math.min(1, Math.max(0, (gesture.startedOn ? 1 : 0) + distance / travelPx));
  return { ...gesture, dragging: true, position, trail };
}

/** What a drag released at `x` leaves the switch at: the way it was flicked, or else the nearer side. */
export function endDrag(gesture: SwitchGesture, x: number, time: number): boolean {
  const [first] = gesture.trail;
  const elapsed = time - first.time;
  const speed = elapsed > 0 && elapsed <= FLICK_WINDOW_MS * 2 ? (x - first.x) / elapsed : 0;
  return Math.abs(speed) >= FLICK_SPEED_PX_PER_MS ? speed > 0 : gesture.position > 0.5;
}
