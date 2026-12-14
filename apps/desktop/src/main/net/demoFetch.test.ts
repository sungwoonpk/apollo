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

  const cities = async (query: string) => {
    const res = await f(`https://geocoding-api.open-meteo.com/v1/search?${query}`);
    return ((await res.json()) as { results: Array<{ name: string; country_code: string }> }).results;
  };

  it('suggests cities from the first letters typed', async () => {
    expect((await cities('name=New&countryCode=US')).map((r) => r.name)).toEqual(['New York', 'Newark', 'New Orleans', 'New Haven']);
  });

  it('says which country each city is in, and keeps to the chosen one', async () => {
    expect(await cities('name=seo&countryCode=KR')).toMatchObject([{ name: 'Seoul', country_code: 'KR' }]);
    expect(await cities('name=seo&countryCode=US')).toEqual([]);
  });

  it('answers the location lookup from the time zone', async () => {
    const body = (await (await f('https://get.geojs.io/v1/ip/geo.json')).json()) as { city: string; timezone: string };
    expect(body.timezone).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
    expect(body.city.length).toBeGreaterThan(0);
  });

  it('asks the real service for the location, the city search and the country news when it is allowed to, and nothing else', async () => {
    const asked: string[] = [];
    const real: typeof fetch = async (input) => {
      asked.push(String(input));
      return new Response('{"city":"Springfield"}');
    };
    const live = createDemoFetch(undefined, real);
    expect(await (await live('https://get.geojs.io/v1/ip/geo.json')).json()).toEqual({ city: 'Springfield' });
    await live('https://geocoding-api.open-meteo.com/v1/search?name=Inc&countryCode=KR');
    await live('https://news.google.com/rss/search?q=Korea');
    await live('https://api.open-meteo.com/v1/forecast?latitude=1&longitude=2');
    await live('https://example.com/');
    expect(asked).toEqual(['https://get.geojs.io/v1/ip/geo.json', 'https://geocoding-api.open-meteo.com/v1/search?name=Inc&countryCode=KR', 'https://news.google.com/rss/search?q=Korea']);
  });

  it('refuses everything else', async () => {
    expect((await f('https://example.com/')).status).toBe(503);
  });
});
