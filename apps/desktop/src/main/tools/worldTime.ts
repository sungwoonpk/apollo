import { DateTime } from 'luxon';

/** Common places people ask about, mapped to IANA zones. An IANA name or UTC also works. */
const PLACES: Record<string, string> = {
  'new york': 'America/New_York', nyc: 'America/New_York', boston: 'America/New_York', washington: 'America/New_York', miami: 'America/New_York', atlanta: 'America/New_York', toronto: 'America/Toronto',
  chicago: 'America/Chicago', dallas: 'America/Chicago', houston: 'America/Chicago', 'mexico city': 'America/Mexico_City',
  denver: 'America/Denver', phoenix: 'America/Phoenix',
  'los angeles': 'America/Los_Angeles', la: 'America/Los_Angeles', 'san francisco': 'America/Los_Angeles', seattle: 'America/Los_Angeles', 'las vegas': 'America/Los_Angeles', vancouver: 'America/Vancouver',
  anchorage: 'America/Anchorage', honolulu: 'Pacific/Honolulu', hawaii: 'Pacific/Honolulu',
  'sao paulo': 'America/Sao_Paulo', 'buenos aires': 'America/Argentina/Buenos_Aires', bogota: 'America/Bogota', lima: 'America/Lima', santiago: 'America/Santiago',
  london: 'Europe/London', dublin: 'Europe/Dublin', lisbon: 'Europe/Lisbon', paris: 'Europe/Paris', madrid: 'Europe/Madrid', berlin: 'Europe/Berlin', rome: 'Europe/Rome', amsterdam: 'Europe/Amsterdam', zurich: 'Europe/Zurich', vienna: 'Europe/Vienna', stockholm: 'Europe/Stockholm', warsaw: 'Europe/Warsaw', athens: 'Europe/Athens', helsinki: 'Europe/Helsinki', istanbul: 'Europe/Istanbul', moscow: 'Europe/Moscow', kyiv: 'Europe/Kyiv',
  cairo: 'Africa/Cairo', lagos: 'Africa/Lagos', nairobi: 'Africa/Nairobi', johannesburg: 'Africa/Johannesburg', 'cape town': 'Africa/Johannesburg',
  dubai: 'Asia/Dubai', 'abu dhabi': 'Asia/Dubai', riyadh: 'Asia/Riyadh', tehran: 'Asia/Tehran', karachi: 'Asia/Karachi', delhi: 'Asia/Kolkata', 'new delhi': 'Asia/Kolkata', mumbai: 'Asia/Kolkata', india: 'Asia/Kolkata', dhaka: 'Asia/Dhaka',
  bangkok: 'Asia/Bangkok', jakarta: 'Asia/Jakarta', hanoi: 'Asia/Ho_Chi_Minh', singapore: 'Asia/Singapore', 'kuala lumpur': 'Asia/Kuala_Lumpur', manila: 'Asia/Manila',
  'hong kong': 'Asia/Hong_Kong', beijing: 'Asia/Shanghai', shanghai: 'Asia/Shanghai', taipei: 'Asia/Taipei', seoul: 'Asia/Seoul', tokyo: 'Asia/Tokyo', osaka: 'Asia/Tokyo',
  sydney: 'Australia/Sydney', melbourne: 'Australia/Melbourne', brisbane: 'Australia/Brisbane', perth: 'Australia/Perth', auckland: 'Pacific/Auckland',
  utc: 'UTC', gmt: 'UTC',
};

export function worldTime(place: string, now: Date): { text: string; zone: string } {
  const key = place.toLowerCase().trim().replace(/^the\s+/, '').replace(/[?.!]+$/, '');
  const zone = PLACES[key] ?? (place.includes('/') ? place.trim() : null);
  if (!zone) throw new Error(`I don't know the time zone for "${place}". Try a major city.`);
  const dt = DateTime.fromJSDate(now).setZone(zone);
  if (!dt.isValid) throw new Error(`I don't know the time zone for "${place}". Try a major city.`);
  const name = key.split(' ').map((w) => (w[0] ?? '').toUpperCase() + w.slice(1)).join(' ');
  const offset = dt.offset === 0 ? 'UTC' : `UTC${dt.offset > 0 ? '+' : '-'}${Math.floor(Math.abs(dt.offset) / 60)}${Math.abs(dt.offset) % 60 ? `:${String(Math.abs(dt.offset) % 60).padStart(2, '0')}` : ''}`;
  const clock = new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: 'numeric', minute: '2-digit', hour12: true })
    .format(now)
    .replace(/[\u202f\u00a0]/g, ' ');
  const weekday = new Intl.DateTimeFormat('en-US', { timeZone: zone, weekday: 'long' }).format(now);
  return { zone, text: `It's ${clock} on ${weekday} in ${place.includes('/') ? zone : name} (${offset}).` };
}
