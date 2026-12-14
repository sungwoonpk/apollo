import { describe, expect, it } from 'vitest';
import { parseIpLocation } from './ipLocation';

const body = { city: 'Boston', region: 'Massachusetts', country: 'United States', latitude: '42.36', longitude: '-71.06', timezone: 'America/New_York' };

describe('IP location', () => {
  it('reads the city, the string coordinates and the time zone', () => {
    expect(parseIpLocation(body, 'UTC')).toEqual({ label: 'Boston, Massachusetts', lat: 42.36, lon: -71.06, tz: 'America/New_York', country: 'United States' });
  });

  it('names the country when there is no separate region', () => {
    expect(parseIpLocation({ ...body, city: 'Singapore', region: '', country: 'Singapore' }, 'UTC')?.label).toBe('Singapore, Singapore');
  });

  it('uses the fallback time zone when none is sent', () => {
    expect(parseIpLocation({ ...body, timezone: undefined }, 'America/Chicago')?.tz).toBe('America/Chicago');
  });

  it('gives nothing without a city or usable coordinates', () => {
    expect(parseIpLocation({ ...body, city: undefined }, 'UTC')).toBeNull();
    expect(parseIpLocation({ ...body, latitude: 'nil' }, 'UTC')).toBeNull();
    expect(parseIpLocation({ ...body, longitude: '' }, 'UTC')).toBeNull();
    expect(parseIpLocation('<html>', 'UTC')).toBeNull();
  });
});
