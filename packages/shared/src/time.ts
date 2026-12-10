/** All persisted timestamps are epoch milliseconds UTC. */
export type EpochMs = number;

export function nowMs(): EpochMs {
  return Date.now();
}

export const MS = {
  second: 1000,
  minute: 60_000,
  hour: 3_600_000,
  day: 86_400_000,
} as const;

/** The short name of a time zone on a given date, such as "EST" or "GMT+9". Empty for an unknown zone. */
export function zoneAbbreviation(tz: string, at: EpochMs = nowMs()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'short' }).formatToParts(at);
    return parts.find((p) => p.type === 'timeZoneName')?.value ?? '';
  } catch {
    return '';
  }
}
