import { describe, expect, it } from 'vitest';
import { DateTime } from 'luxon';
import { type HttpClient } from '../net/httpClient';
import { createTodayProvider } from './today';

const at = DateTime.fromISO('2026-12-15T20:30', { zone: 'America/New_York' });
const times = Array.from({ length: 8 }, (_, i) => at.startOf('hour').plus({ hours: i - 1 }).toISO({ includeOffset: false, suppressSeconds: true, suppressMilliseconds: true }));

function provider(body: unknown) {
  const http = { getJson: async () => body } as unknown as HttpClient;
  return createTodayProvider({
    http,
    getHome: () => ({ label: 'Columbus, Ohio', lat: 40, lon: -83, tz: 'America/New_York' }),
    getUnits: () => 'imperial',
    getLatestBrief: () => null,
    now: () => at.toMillis(),
  });
}

describe('Home weather', () => {
  it('marks the hours after dark, so a clear night shows a moon and not a sun', async () => {
    const res = await provider({
      current: { temperature_2m: 50, apparent_temperature: 48, weather_code: 0, precipitation: 0, wind_speed_10m: 3, is_day: 0 },
      hourly: {
        time: times,
        temperature_2m: times.map(() => 50),
        precipitation_probability: times.map(() => 0),
        weather_code: times.map(() => 0),
        is_day: times.map((_, i) => (i === 0 ? 1 : 0)),
      },
    }).get();
    expect(res.weather?.now.night).toBe(true);
    expect(res.weather?.hours).toHaveLength(6);
    expect(res.weather?.hours.every((h) => h.night === true)).toBe(true);
  });

  it('asks for the hours in the home time zone, since it reads them as that zone\'s wall clock', async () => {
    const asked: string[] = [];
    const http = { getJson: async (url: string) => { asked.push(url); return {}; } } as unknown as HttpClient;
    await createTodayProvider({
      http,
      getHome: () => ({ label: 'Columbus, Ohio', lat: 40, lon: -83, tz: 'America/New_York' }),
      getUnits: () => 'imperial',
      getLatestBrief: () => null,
      now: () => at.toMillis(),
    }).get();
    expect(asked[0]).toContain('&timezone=America%2FNew_York');
  });

  it('leaves the flag off when the forecast does not say', async () => {
    const res = await provider({
      current: { temperature_2m: 50, apparent_temperature: 48, weather_code: 2, precipitation: 0, wind_speed_10m: 3 },
      hourly: { time: times, temperature_2m: times.map(() => 50), precipitation_probability: times.map(() => 0), weather_code: times.map(() => 2) },
    }).get();
    expect(res.weather?.now.night).toBeUndefined();
    expect(res.weather?.hours[0]?.night).toBeUndefined();
  });
});
