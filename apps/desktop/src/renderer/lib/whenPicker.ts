import { DateTime } from 'luxon';

/** The 42 days (six weeks) a month page shows, as YYYY-MM-DD, starting on the chosen first weekday. */
export function monthGrid(year: number, month: number, sundayFirst: boolean): string[] {
  const first = DateTime.utc(year, month, 1);
  // luxon weekday: Monday 1 … Sunday 7
  const back = sundayFirst ? first.weekday % 7 : first.weekday - 1;
  const start = first.minus({ days: back });
  return Array.from({ length: 42 }, (_, i) => start.plus({ days: i }).toISODate() ?? '');
}

/** Every quarter hour of a day as HH:mm. */
export function quarterHours(): string[] {
  return Array.from({ length: 96 }, (_, i) => `${String(Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`);
}

/** Minutes between two local ISO date-times (YYYY-MM-DDTHH:mm). */
export function minutesBetween(fromIso: string, toIso: string): number {
  return Math.round(DateTime.fromISO(toIso, { zone: 'utc' }).diff(DateTime.fromISO(fromIso, { zone: 'utc' }), 'minutes').minutes);
}

/** Moves a local ISO date-time by some minutes, keeping the YYYY-MM-DDTHH:mm shape. */
export function addMinutes(iso: string, minutes: number): string {
  return DateTime.fromISO(iso, { zone: 'utc' }).plus({ minutes }).toISO({ includeOffset: false, suppressSeconds: true, suppressMilliseconds: true })?.slice(0, 16) ?? iso;
}

/** A new start keeps the event as long as it was: the end moves with it. */
export function moveStart(startIso: string, endIso: string, nextStart: string): { startIso: string; endIso: string } {
  const length = Math.max(0, minutesBetween(startIso, endIso));
  return { startIso: nextStart, endIso: addMinutes(nextStart, length) };
}
