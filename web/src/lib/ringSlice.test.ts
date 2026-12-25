import { describe, expect, it } from 'vitest';
import { ringSlicePath } from './ringSlice';

const RING = { center: 32, outerRadius: 32, innerRadius: 23 };

function pointAngles(path: string): number[] {
  return [...path.matchAll(/(-?[\d.]+) (-?[\d.]+)(?=[MLAZ])/g)].map(([, x, y]) => Math.atan2(Number(x) - RING.center, RING.center - Number(y)));
}

describe('ringSlicePath', () => {
  it.each([0.02, 0.2, 1, 3])('keeps a slice of %f rad within its own angles', (endAngle) => {
    const path = ringSlicePath({ ...RING, startAngle: 0, endAngle });
    const angles = pointAngles(path);
    expect(path).not.toContain('NaN');
    expect(angles).toHaveLength(9);
    expect(Math.min(...angles)).toBeGreaterThanOrEqual(-0.001);
    expect(Math.max(...angles)).toBeLessThanOrEqual(endAngle + 0.001);
  });

  it('rounds the ends fully when there is room, and less on a sliver', () => {
    expect(ringSlicePath({ ...RING, startAngle: 0, endAngle: 1 })).toContain('A4.5 4.5');
    expect(ringSlicePath({ ...RING, startAngle: 0, endAngle: 0.1 })).not.toContain('A4.5 4.5');
  });

  it('takes the long way round for more than half of the ring', () => {
    expect(ringSlicePath({ ...RING, startAngle: 0, endAngle: 5 })).toContain('A32 32 0 1 1');
  });
});
