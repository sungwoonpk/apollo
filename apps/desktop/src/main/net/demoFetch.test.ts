import { describe, expect, it } from 'vitest';
import { createDemoFetch } from './demoFetch';

const f = createDemoFetch(() => new Date('2026-11-08T12:00:00Z'));

describe('demo transport', () => {
  it('serves a five day forecast', async () => {
    const res = await f('https://api.open-meteo.com/v1/forecast?latitude=1&longitude=2');
    const body = (await res.json()) as { daily: { time: string[] } };
    expect(body.daily.time).toHaveLength(5);
    expect(body.daily.time[0]).toBe('2026-11-08');
  });

  it('serves feeds that name their items', async () => {
    const xml = await (await f('https://hnrss.org/frontpage')).text();
    expect(xml).toContain('<item>');
    expect(xml).toContain('demo.invalid');
  });

  it('finds the city that was typed, not a fixed one', async () => {
    const res = await f('https://geocoding-api.open-meteo.com/v1/search?name=new%20york&count=5');
    expect(((await res.json()) as { results: Array<{ name: string }> }).results.map((r) => r.name)).toEqual(['New York']);
  });

  it('answers the location lookup from the time zone', async () => {
    const body = (await (await f('https://get.geojs.io/v1/ip/geo.json')).json()) as { city: string; timezone: string };
    expect(body.timezone).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
    expect(body.city.length).toBeGreaterThan(0);
  });

  it('refuses everything else', async () => {
    expect((await f('https://example.com/')).status).toBe(503);
  });
});
