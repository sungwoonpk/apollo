import { type InvokeRes } from '@apollo/shared';

/**
 * Approximate city from the internet address, through GeoJS (keyless, HTTPS,
 * keeps no access logs). It runs only after the user presses Allow; nothing
 * calls it on its own.
 */
export const IP_LOCATION_URL = 'https://get.geojs.io/v1/ip/geo.json';

export type DetectedPlace = NonNullable<InvokeRes<'location.detect'>['place']>;

/** Returns null when the answer has no usable coordinates or no place name. */
export function parseIpLocation(body: unknown, fallbackTz: string): DetectedPlace | null {
  if (typeof body !== 'object' || body === null) return null;
  const b = body as Record<string, unknown>;
  const text = (key: string): string => (typeof b[key] === 'string' ? (b[key] as string).trim() : '');
  // GeoJS sends latitude and longitude as strings.
  const lat = text('latitude') ? Number(text('latitude')) : Number.NaN;
  const lon = text('longitude') ? Number(text('longitude')) : Number.NaN;
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  // A country alone is too coarse to give a useful forecast.
  const city = text('city');
  if (!city) return null;
  const region = text('region');
  const label = [city, region && region !== city ? region : text('country')].filter(Boolean).join(', ');
  const country = text('country');
  return { label, lat, lon, tz: text('timezone') || fallbackTz, ...(country ? { country } : {}) };
}
