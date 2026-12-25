const MINUTE_MS = 60_000;
const LAST_MINUTE_MS = 50_000;

/** An estimate for prose, no more exact than the pace it comes from. */
export function describeTimeLeft(ms: number): string {
  if (ms < LAST_MINUTE_MS) return 'less than a minute left';
  const minutes = Math.max(1, Math.round(ms / MINUTE_MS));
  return `about ${minutes} minute${minutes === 1 ? '' : 's'} left`;
}
