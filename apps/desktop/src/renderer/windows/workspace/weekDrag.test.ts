import { describe, expect, it } from 'vitest';
import { dragSpot } from './WeekView';

const H = 3_600_000;
const day = Date.UTC(2026, 11, 15);
const orig = { start: day + 9 * H, end: day + 10 * H };

describe('dragSpot', () => {
  it('moves in quarter-hour steps and keeps the length', () => {
    expect(dragSpot('move', orig, 0.6 * H, 0, day)).toEqual({ start: day + 9.5 * H, end: day + 10.5 * H, shift: 0 });
  });
  it('keeps a moved event inside its day', () => {
    expect(dragSpot('move', orig, 20 * H, 2, day)).toEqual({ start: day + 23 * H, end: day + 24 * H, shift: 2 });
    expect(dragSpot('move', orig, -12 * H, 0, day).start).toBe(day);
  });
  it('stretches from either edge but never below a quarter hour', () => {
    expect(dragSpot('bottom', orig, 0.5 * H, 3, day)).toEqual({ start: orig.start, end: day + 10.5 * H, shift: 0 });
    expect(dragSpot('bottom', orig, -5 * H, 0, day).end).toBe(orig.start + 15 * 60_000);
    expect(dragSpot('top', orig, -1 * H, 0, day)).toEqual({ start: day + 8 * H, end: orig.end, shift: 0 });
    expect(dragSpot('top', orig, 5 * H, 0, day).start).toBe(orig.end - 15 * 60_000);
  });
});
