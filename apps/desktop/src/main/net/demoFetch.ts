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

/** A list of well-known cities standing in for the geocoding service (the real one knows far more): name, region, country, time zone, position. */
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
  ['Montreal', 'Quebec', 'Canada', 'CA', 'America/Toronto', 45.5, -73.57],
  ['Calgary', 'Alberta', 'Canada', 'CA', 'America/Edmonton', 51.05, -114.07],
  ['Ottawa', 'Ontario', 'Canada', 'CA', 'America/Toronto', 45.42, -75.7],
  ['Phoenix', 'Arizona', 'United States', 'US', 'America/Phoenix', 33.45, -112.07],
  ['Portland', 'Oregon', 'United States', 'US', 'America/Los_Angeles', 45.52, -122.68],
  ['San Diego', 'California', 'United States', 'US', 'America/Los_Angeles', 32.72, -117.16],
  ['Philadelphia', 'Pennsylvania', 'United States', 'US', 'America/New_York', 39.95, -75.17],
  ['Honolulu', 'Hawaii', 'United States', 'US', 'Pacific/Honolulu', 21.31, -157.86],
  ['Anchorage', 'Alaska', 'United States', 'US', 'America/Anchorage', 61.22, -149.9],
  ['Mexico City', 'Mexico City', 'Mexico', 'MX', 'America/Mexico_City', 19.43, -99.13],
  ['Guadalajara', 'Jalisco', 'Mexico', 'MX', 'America/Mexico_City', 20.67, -103.35],
  ['Sao Paulo', 'Sao Paulo', 'Brazil', 'BR', 'America/Sao_Paulo', -23.55, -46.63],
  ['Rio de Janeiro', 'Rio de Janeiro', 'Brazil', 'BR', 'America/Sao_Paulo', -22.91, -43.17],
  ['Buenos Aires', 'Buenos Aires', 'Argentina', 'AR', 'America/Argentina/Buenos_Aires', -34.61, -58.38],
  ['Santiago', 'Santiago Metropolitan', 'Chile', 'CL', 'America/Santiago', -33.45, -70.67],
  ['Bogota', 'Bogota', 'Colombia', 'CO', 'America/Bogota', 4.71, -74.07],
  ['Lima', 'Lima', 'Peru', 'PE', 'America/Lima', -12.05, -77.04],
  ['Manchester', 'England', 'United Kingdom', 'GB', 'Europe/London', 53.48, -2.24],
  ['Edinburgh', 'Scotland', 'United Kingdom', 'GB', 'Europe/London', 55.95, -3.19],
  ['Dublin', 'Leinster', 'Ireland', 'IE', 'Europe/Dublin', 53.35, -6.26],
  ['Madrid', 'Madrid', 'Spain', 'ES', 'Europe/Madrid', 40.42, -3.7],
  ['Barcelona', 'Catalonia', 'Spain', 'ES', 'Europe/Madrid', 41.39, 2.16],
  ['Lisbon', 'Lisbon', 'Portugal', 'PT', 'Europe/Lisbon', 38.72, -9.14],
  ['Rome', 'Lazio', 'Italy', 'IT', 'Europe/Rome', 41.89, 12.48],
  ['Milan', 'Lombardy', 'Italy', 'IT', 'Europe/Rome', 45.46, 9.19],
  ['Munich', 'Bavaria', 'Germany', 'DE', 'Europe/Berlin', 48.14, 11.58],
  ['Hamburg', 'Hamburg', 'Germany', 'DE', 'Europe/Berlin', 53.55, 9.99],
  ['Amsterdam', 'North Holland', 'Netherlands', 'NL', 'Europe/Amsterdam', 52.37, 4.9],
  ['Brussels', 'Brussels', 'Belgium', 'BE', 'Europe/Brussels', 50.85, 4.35],
  ['Zurich', 'Zurich', 'Switzerland', 'CH', 'Europe/Zurich', 47.38, 8.54],
  ['Vienna', 'Vienna', 'Austria', 'AT', 'Europe/Vienna', 48.21, 16.37],
  ['Stockholm', 'Stockholm', 'Sweden', 'SE', 'Europe/Stockholm', 59.33, 18.07],
  ['Oslo', 'Oslo', 'Norway', 'NO', 'Europe/Oslo', 59.91, 10.75],
  ['Copenhagen', 'Capital Region', 'Denmark', 'DK', 'Europe/Copenhagen', 55.68, 12.57],
  ['Helsinki', 'Uusimaa', 'Finland', 'FI', 'Europe/Helsinki', 60.17, 24.94],
  ['Warsaw', 'Mazovia', 'Poland', 'PL', 'Europe/Warsaw', 52.23, 21.01],
  ['Prague', 'Prague', 'Czechia', 'CZ', 'Europe/Prague', 50.08, 14.44],
  ['Athens', 'Attica', 'Greece', 'GR', 'Europe/Athens', 37.98, 23.73],
  ['Istanbul', 'Istanbul', 'Turkey', 'TR', 'Europe/Istanbul', 41.01, 28.98],
  ['Moscow', 'Moscow', 'Russia', 'RU', 'Europe/Moscow', 55.76, 37.62],
  ['Kyiv', 'Kyiv', 'Ukraine', 'UA', 'Europe/Kyiv', 50.45, 30.52],
  ['Tel Aviv', 'Tel Aviv', 'Israel', 'IL', 'Asia/Jerusalem', 32.09, 34.78],
  ['Jerusalem', 'Jerusalem', 'Israel', 'IL', 'Asia/Jerusalem', 31.77, 35.22],
  ['Dubai', 'Dubai', 'United Arab Emirates', 'AE', 'Asia/Dubai', 25.2, 55.27],
  ['Riyadh', 'Riyadh', 'Saudi Arabia', 'SA', 'Asia/Riyadh', 24.71, 46.68],
  ['Cairo', 'Cairo', 'Egypt', 'EG', 'Africa/Cairo', 30.04, 31.24],
  ['Lagos', 'Lagos', 'Nigeria', 'NG', 'Africa/Lagos', 6.52, 3.38],
  ['Nairobi', 'Nairobi', 'Kenya', 'KE', 'Africa/Nairobi', -1.29, 36.82],
  ['Johannesburg', 'Gauteng', 'South Africa', 'ZA', 'Africa/Johannesburg', -26.2, 28.05],
  ['Cape Town', 'Western Cape', 'South Africa', 'ZA', 'Africa/Johannesburg', -33.92, 18.42],
  ['Casablanca', 'Casablanca-Settat', 'Morocco', 'MA', 'Africa/Casablanca', 33.57, -7.59],
  ['Mumbai', 'Maharashtra', 'India', 'IN', 'Asia/Kolkata', 19.08, 72.88],
  ['Delhi', 'Delhi', 'India', 'IN', 'Asia/Kolkata', 28.61, 77.21],
  ['Bengaluru', 'Karnataka', 'India', 'IN', 'Asia/Kolkata', 12.97, 77.59],
  ['Karachi', 'Sindh', 'Pakistan', 'PK', 'Asia/Karachi', 24.86, 67.01],
  ['Dhaka', 'Dhaka', 'Bangladesh', 'BD', 'Asia/Dhaka', 23.81, 90.41],
  ['Bangkok', 'Bangkok', 'Thailand', 'TH', 'Asia/Bangkok', 13.76, 100.5],
  ['Singapore', 'Singapore', 'Singapore', 'SG', 'Asia/Singapore', 1.29, 103.85],
  ['Kuala Lumpur', 'Kuala Lumpur', 'Malaysia', 'MY', 'Asia/Kuala_Lumpur', 3.14, 101.69],
  ['Jakarta', 'Jakarta', 'Indonesia', 'ID', 'Asia/Jakarta', -6.21, 106.85],
  ['Manila', 'Metro Manila', 'Philippines', 'PH', 'Asia/Manila', 14.6, 120.98],
  ['Hanoi', 'Hanoi', 'Vietnam', 'VN', 'Asia/Ho_Chi_Minh', 21.03, 105.85],
  ['Ho Chi Minh City', 'Ho Chi Minh', 'Vietnam', 'VN', 'Asia/Ho_Chi_Minh', 10.82, 106.63],
  ['Beijing', 'Beijing', 'China', 'CN', 'Asia/Shanghai', 39.9, 116.41],
  ['Shanghai', 'Shanghai', 'China', 'CN', 'Asia/Shanghai', 31.23, 121.47],
  ['Hong Kong', 'Hong Kong', 'Hong Kong', 'HK', 'Asia/Hong_Kong', 22.32, 114.17],
  ['Taipei', 'Taipei', 'Taiwan', 'TW', 'Asia/Taipei', 25.03, 121.57],
  ['Osaka', 'Osaka', 'Japan', 'JP', 'Asia/Tokyo', 34.69, 135.5],
  ['Kyoto', 'Kyoto', 'Japan', 'JP', 'Asia/Tokyo', 35.01, 135.77],
  ['Incheon', 'Incheon', 'South Korea', 'KR', 'Asia/Seoul', 37.46, 126.71],
  ['Daegu', 'Daegu', 'South Korea', 'KR', 'Asia/Seoul', 35.87, 128.6],
  ['Melbourne', 'Victoria', 'Australia', 'AU', 'Australia/Melbourne', -37.81, 144.96],
  ['Brisbane', 'Queensland', 'Australia', 'AU', 'Australia/Brisbane', -27.47, 153.03],
  ['Perth', 'Western Australia', 'Australia', 'AU', 'Australia/Perth', -31.95, 115.86],
  ['Auckland', 'Auckland', 'New Zealand', 'NZ', 'Pacific/Auckland', -36.85, 174.76],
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
    current: { temperature_2m: 61, apparent_temperature: 59, weather_code: 2, precipitation: 0, wind_speed_10m: 9, precipitation_probability: 10, is_day: isDay(DateTime.fromJSDate(now, { zone: 'America/Los_Angeles' }).hour) },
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
    is_day: hours.map((h) => isDay(h.hour)),
  };
}

/** The demo sun is up from 7 AM to 5 PM. */
const isDay = (hour: number): number => (hour >= 7 && hour < 17 ? 1 : 0);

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
