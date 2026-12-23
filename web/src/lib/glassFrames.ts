// Below 25 frames a second. A phone in low power mode holds every page to 30, and that is not the glass.
const CHOPPY_FRAME_MS = 40;
const CHOPPY_SHARE = 0.5;

/** Whether an animation spent most of its time on frames too long to look like motion. Counting frames instead would miss the slowest devices, which draw only two or three. */
export function isChoppy(frameTimes: number[]): boolean {
  const total = frameTimes.reduce((sum, time) => sum + time, 0);
  const choppy = frameTimes.filter((time) => time > CHOPPY_FRAME_MS).reduce((sum, time) => sum + time, 0);
  return choppy > total * CHOPPY_SHARE;
}
