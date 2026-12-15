import { describe, expect, it } from 'vitest';
import { STRINGS } from '@apollo/shared';
import { addMinutes, minutesBetween, monthGrid, moveStart, quarterHours } from './whenPicker';

describe('whenPicker', () => {
  it('lays a month out from the chosen first weekday', () => {
    // December 2026 starts on a Tuesday.
    expect(monthGrid(2026, 12, false)[0]).toBe('2026-11-30');
    expect(monthGrid(2026, 12, true)[0]).toBe('2026-11-29');
    expect(monthGrid(2026, 12, false)).toHaveLength(42);
  });
  it('lists every quarter hour', () => {
    const q = quarterHours();
    expect(q).toHaveLength(96);
    expect(q[0]).toBe('00:00');
    expect(q[95]).toBe('23:45');
  });
  it('keeps the length when the start moves, across midnight too', () => {
    expect(moveStart('2026-12-15T09:00', '2026-12-15T10:30', '2026-12-15T23:00')).toEqual({ startIso: '2026-12-15T23:00', endIso: '2026-12-16T00:30' });
    expect(minutesBetween('2026-12-15T09:00', '2026-12-15T10:30')).toBe(90);
    expect(addMinutes('2026-12-15T23:45', 30)).toBe('2026-12-16T00:15');
  });
  it('says how long', () => {
    expect(STRINGS.workspace.editor.eventLength(30)).toBe('30 min');
    expect(STRINGS.workspace.editor.eventLength(60)).toBe('1 hr');
    expect(STRINGS.workspace.editor.eventLength(90)).toBe('1 hr 30 min');
  });
});
