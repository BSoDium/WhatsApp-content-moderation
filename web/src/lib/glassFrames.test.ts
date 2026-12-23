import { describe, expect, it } from 'vitest';
import { isChoppy } from './glassFrames';

describe('isChoppy', () => {
  it('accepts 60 frames a second and the 30 of a phone in low power mode', () => {
    expect(isChoppy(Array(30).fill(16.7))).toBe(false);
    expect(isChoppy(Array(15).fill(33.4))).toBe(false);
  });

  it('forgives a pause that leaves most of the animation smooth', () => {
    expect(isChoppy([...Array(20).fill(16.7), 150])).toBe(false);
  });

  it('reports an animation that stays under 25 frames a second', () => {
    expect(isChoppy([50, 66, 48, 90, 55])).toBe(true);
  });

  it('reports a device so slow that it drew almost nothing', () => {
    expect(isChoppy([480])).toBe(true);
  });

  it('has no opinion without frames', () => {
    expect(isChoppy([])).toBe(false);
  });
});
