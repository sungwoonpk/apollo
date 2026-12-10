import { describe, expect, it } from 'vitest';
import { approach, orbTargets } from './orbMotion';

describe('orbTargets', () => {
  it('flows faster and brighter with a louder voice while listening', () => {
    const quiet = orbTargets('listening', 0, 0);
    const loud = orbTargets('listening', 1, 0);
    expect(loud.swirl).toBeGreaterThan(quiet.swirl);
    expect(loud.energy).toBeGreaterThan(quiet.energy);
  });
  it('is calm when idle and fastest while thinking', () => {
    expect(orbTargets('idle', 0, 0).swirl).toBeLessThan(orbTargets('thinking', 0, 0).swirl);
  });
  it('tints red only on error', () => {
    expect(orbTargets('error', 0, 0).error).toBe(1);
    expect(orbTargets('speaking', 0, 0).error).toBe(0);
  });
  it('clamps an out of range level', () => {
    expect(orbTargets('listening', 9, 0).energy).toBeLessThanOrEqual(1);
    expect(orbTargets('listening', -3, 0).energy).toBeGreaterThanOrEqual(0.35);
  });
  it('pulses while speaking', () => {
    expect(orbTargets('speaking', 0, 0).energy).not.toBe(orbTargets('speaking', 0, 0.3).energy);
  });
});

describe('approach', () => {
  it('moves toward the target without overshooting', () => {
    const next = approach(0, 1, 8, 1 / 60);
    expect(next).toBeGreaterThan(0);
    expect(next).toBeLessThan(1);
  });
  it('depends on elapsed time, not on frame count', () => {
    const oneStep = approach(0, 1, 8, 0.1);
    const twoSteps = approach(approach(0, 1, 8, 0.05), 1, 8, 0.05);
    expect(oneStep).toBeCloseTo(twoSteps, 6);
  });
});
