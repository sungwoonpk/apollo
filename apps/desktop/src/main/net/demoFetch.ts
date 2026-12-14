/**
 * Demo-mode transport (APOLLO_DEMO=1, dev builds only). It stands in for
 * net.fetch so weather and news fill in with made-up data and nothing leaves
 * the computer. The real parsing and rendering code still runs on these
 * responses. Any other URL answers 503, which the callers already handle.
 *
 * The exception is where the person is: "Use my location", the city search and
 * the news about their country. A made-up city, a list that stops at 29 cities or
 * made-up national news looks like a wrong answer, so when `locate` is given those
 * lookups go to the real services (free, no key).
 */
import { DateTime } from 'luxon';

export function createDemoFetch(now: () => Date = () => new Date(), locate?: typeof fetch): typeof fetch {
  return async (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    if (url.hostname === 'api.open-meteo.com') return json(forecast(now()));
    if (url.hostname === 'geocoding-api.open-meteo.com') {
      // Without `locate` (screenshots), the short list below keeps the pictures the same every run.
      if (locate) return locate(input, init);
      return json({ results: demoCities(url.searchParams.get('name') ?? '', url.searchParams.get('countryCode')) });
    }
    if (url.hostname === 'news.google.com' && locate) return locate(input, init);
    if (url.hostname === 'get.geojs.io') {
      // Without `locate` (screenshots), a made-up city in this computer's own time zone.
      return locate ? locate(input, init) : json(demoIpLocation(Intl.DateTimeFormat().resolvedOptions().timeZone));
    }
    if (url.hostname === 'calendars.demo.invalid') return new Response(demoIcs(now()), { status: 200, headers: { 'content-type': 'text/calendar' } });
    const feed = FEEDS[url.hostname];
    if (feed) return new Response(rss(feed.title, feed.items, now()), { status: 200, headers: { 'content-type': 'application/rss+xml' } });
    return new Response('demo mode: no network', { status: 503 });
  };
}

/** A short list standing in for the geocoding service: name, region, country, time zone, position. */
const CITIES: ReadonlyArray<readonly [string, string, string, string, string, number, number]> = [
  ['New York', 'New York', 'United States', 'US', 'America/New_York', 40.71, -74.01],
  ['Newark', 'New Jersey', 'United States', 'US', 'America/New_York', 40.74, -74.17],
  ['New Orleans', 'Louisiana', 'United States', 'US', 'America/Chicago', 29.95, -90.08],
  ['New Haven', 'Connecticut', 'United States', 'US', 'America/New_York', 41.31, -72.92],
  ['Columbus', 'Ohio', 'United States', 'US', 'America/New_York', 39.96, -83.0],
  ['Cleveland', 'Ohio', 'United States', 'US', 'America/New_York', 41.5, -81.7],
  ['Cincinnati', 'Ohio', 'United States', 'US', 'America/New_York', 39.1, -84.51],
  ['Dayton', 'Ohio', 'United States', 'US', 'America/New_York', 39.76, -84.19],
  ['Toledo', 'Ohio', 'United States', 'US', 'America/New_York', 41.66, -83.56],
  ['Boston', 'Massachusetts', 'United States', 'US', 'America/New_York', 42.36, -71.06],
  ['Washington', 'District of Columbia', 'United States', 'US', 'America/New_York', 38.9, -77.04],
  ['Atlanta', 'Georgia', 'United States', 'US', 'America/New_York', 33.75, -84.39],
  ['Miami', 'Florida', 'United States', 'US', 'America/New_York', 25.76, -80.19],
  ['Chicago', 'Illinois', 'United States', 'US', 'America/Chicago', 41.88, -87.63],
  ['Austin', 'Texas', 'United States', 'US', 'America/Chicago', 30.27, -97.74],
  ['Dallas', 'Texas', 'United States', 'US', 'America/Chicago', 32.78, -96.8],
  ['Houston', 'Texas', 'United States', 'US', 'America/Chicago', 29.76, -95.37],
  ['Denver', 'Colorado', 'United States', 'US', 'America/Denver', 39.74, -104.99],
  ['Seattle', 'Washington', 'United States', 'US', 'America/Los_Angeles', 47.61, -122.33],
  ['San Francisco', 'California', 'United States', 'US', 'America/Los_Angeles', 37.77, -122.42],
  ['Los Angeles', 'California', 'United States', 'US', 'America/Los_Angeles', 34.05, -118.24],
  ['Toronto', 'Ontario', 'Canada', 'CA', 'America/Toronto', 43.65, -79.38],
  ['Vancouver', 'British Columbia', 'Canada', 'CA', 'America/Vancouver', 49.28, -123.12],
  ['London', 'England', 'United Kingdom', 'GB', 'Europe/London', 51.51, -0.13],
  ['Paris', 'Île-de-France', 'France', 'FR', 'Europe/Paris', 48.86, 2.35],
  ['Berlin', 'Berlin', 'Germany', 'DE', 'Europe/Berlin', 52.52, 13.41],
  ['Seoul', 'Seoul', 'South Korea', 'KR', 'Asia/Seoul', 37.57, 126.98],
  ['Busan', 'Busan', 'South Korea', 'KR', 'Asia/Seoul', 35.18, 129.08],
  ['Tokyo', 'Tokyo', 'Japan', 'JP', 'Asia/Tokyo', 35.69, 139.69],
  ['Sydney', 'New South Wales', 'Australia', 'AU', 'Australia/Sydney', -33.87, 151.21],
];

/** Cities that start with what was typed, in the chosen country, shaped like the real answer. */
function demoCities(query: string, countryCode: string | null): unknown[] {
  const typed = query.trim().toLowerCase();
  if (!typed) return [];
  return CITIES.filter(([name, , , code]) => name.toLowerCase().startsWith(typed) && (!countryCode || code === countryCode.toUpperCase())).map(
    ([name, admin1, country, code, timezone, latitude, longitude]) => ({ name, admin1, country, country_code: code, timezone, latitude, longitude }),
  );
}

function demoIpLocation(tz: string): unknown {
  // Naming a real city here reads as a wrong guess about where the user is.
  return { city: 'Demo City', latitude: '40', longitude: '-74', timezone: tz };
}

const json = (body: unknown): Response => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });

function forecast(now: Date): unknown {
  const days = Array.from({ length: 5 }, (_, i) => new Date(now.getTime() + i * 86_400_000).toISOString().slice(0, 10));
  return {
    current: { temperature_2m: 61, apparent_temperature: 59, weather_code: 2, precipitation: 0, wind_speed_10m: 9, precipitation_probability: 10 },
    hourly: hourly(now),
    daily: {
      time: days,
      temperature_2m_max: [63, 65, 60, 58, 62],
      temperature_2m_min: [51, 52, 49, 47, 50],
      weather_code: [2, 1, 61, 3, 0],
      precipitation_probability_max: [10, 5, 60, 30, 0],
    },
  };
}

/** 48 hours from local midnight in the demo home time zone, in the shape the real API returns. */
function hourly(now: Date): unknown {
  const start = DateTime.fromJSDate(now, { zone: 'America/Los_Angeles' }).startOf('day');
  const hours = Array.from({ length: 48 }, (_, i) => start.plus({ hours: i }));
  return {
    time: hours.map((h) => h.toISO({ includeOffset: false, suppressSeconds: true, suppressMilliseconds: true })),
    temperature_2m: hours.map((h) => Math.round(54 + 9 * Math.sin(((h.hour - 9) / 24) * 2 * Math.PI))),
    precipitation_probability: hours.map((h) => (h.hour >= 16 && h.hour <= 19 ? 20 : 5)),
    weather_code: hours.map((h) => (h.hour >= 7 && h.hour <= 18 ? 2 : 0)),
  };
}

interface DemoItem { title: string; snippet: string }
const FEEDS: Record<string, { title: string; items: DemoItem[] }> = {
  'feeds.apnews.com': {
    title: 'Demo Wire',
    items: [
      { title: 'City council approves new bike lanes downtown', snippet: 'The plan adds eleven miles of protected lanes over two years.' },
      { title: 'Regional rail service to add weekend trains', snippet: 'Riders can expect trains every thirty minutes starting in spring.' },
    ],
  },
  'feeds.bbci.co.uk': {
    title: 'Demo World',
    items: [
      { title: 'Scientists map a deep-sea ridge in record detail', snippet: 'A month-long survey produced the first full picture of the ridge.' },
      { title: 'Harvest festival draws record crowds', snippet: 'Organisers say attendance doubled compared with last year.' },
    ],
  },
  'www.theverge.com': {
    title: 'Demo Tech',
    items: [
      { title: 'A small team ships an open-source note-taking app', snippet: 'The app keeps everything on the device and syncs nothing.' },
      { title: 'New laptop chips promise a full day of battery', snippet: 'Early reviews point to longer battery life at the same speed.' },
    ],
  },
  'hnrss.org': {
    title: 'Demo Hacker Feed',
    items: [
      { title: 'Show: a desktop assistant that runs offline', snippet: 'Local-first design, SQLite storage, no account needed.' },
      { title: 'Why small tools tend to outlive big platforms', snippet: 'An essay on maintenance, scope and boring technology.' },
    ],
  },
};

function rss(title: string, items: DemoItem[], now: Date): string {
  const body = items
    .map((it, i) => {
      const when = new Date(now.getTime() - (i + 1) * 3_600_000).toUTCString();
      const slug = it.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
      return `<item><title>${esc(it.title)}</title><link>https://demo.invalid/${slug}</link><description>${esc(it.snippet)}</description><pubDate>${when}</pubDate></item>`;
    })
    .join('');
  return `<?xml version="1.0"?><rss version="2.0"><channel><title>${esc(title)}</title>${body}</channel></rss>`;
}

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** A small shared calendar for demo runs: dates are relative to today so they always show in the current month. */
function demoIcs(now: Date): string {
  const day = (offset: number): DateTime => DateTime.fromJSDate(now, { zone: 'utc' }).startOf('day').plus({ days: offset });
  const date = (d: DateTime): string => (d.toISODate() ?? '').replace(/-/g, '');
  const stamp = (d: DateTime, h: number): string => `${date(d)}T${String(h).padStart(2, '0')}0000Z`;
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'X-WR-CALNAME:Team Calendar',
    'BEGIN:VEVENT', 'UID:demo-sync', 'SUMMARY:Team sync', `DTSTART:${stamp(day(1), 15)}`, `DTEND:${stamp(day(1), 16)}`, 'LOCATION:Room 4', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:demo-offsite', 'SUMMARY:Team offsite', `DTSTART;VALUE=DATE:${date(day(3))}`, `DTEND;VALUE=DATE:${date(day(4))}`, 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:demo-planning', 'SUMMARY:Weekly planning', `DTSTART:${stamp(day(0), 14)}`, `DTEND:${stamp(day(0), 15)}`, 'RRULE:FREQ=WEEKLY', 'END:VEVENT',
    'END:VCALENDAR', '',
  ].join('\r\n');
}
