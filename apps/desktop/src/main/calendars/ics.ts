import { DateTime } from 'luxon';
import { isValidRrule } from '../db/repos/events';

/**
 * A small reader for iCalendar (.ics) text, the format a calendar link serves.
 * It keeps what Apollo shows: title, start and end, place, notes, repeats and
 * the dates skipped or moved inside a repeat. Pure: no network and no database,
 * so it is easy to test.
 */

export interface IcsEvent {
  uid: string;
  /** Set on a moved or changed single occurrence of a repeating event: the day it replaces. */
  recurrenceDay: string | null;
  /** A cancelled single occurrence (only kept so its day can be skipped in the repeating event). */
  cancelled?: boolean;
  title: string;
  startTs: number;
  endTs: number | null;
  tz: string;
  allDay: boolean;
  rrule: string | null;
  /** Days (YYYY-MM-DD) a repeating event skips. */
  exdates: string[];
  location: string | null;
  notes: string | null;
}

export interface IcsParsed {
  name: string | null;
  events: IcsEvent[];
}

/** A link that serves a huge calendar is cut off here rather than filling the database. */
export const ICS_MAX_EVENTS = 5000;

interface Prop {
  name: string;
  params: Record<string, string>;
  value: string;
}

/** Join folded lines (a line that starts with a space or tab continues the one before). */
function unfold(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    if ((raw.startsWith(' ') || raw.startsWith('\t')) && out.length > 0) out[out.length - 1] += raw.slice(1);
    else out.push(raw);
  }
  return out.filter((l) => l.length > 0);
}

function parseProp(line: string): Prop | null {
  // The value starts at the first colon that is not inside a quoted parameter.
  let inQuote = false;
  let colon = -1;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') inQuote = !inQuote;
    else if (ch === ':' && !inQuote) { colon = i; break; }
  }
  if (colon < 1) return null;
  const head = line.slice(0, colon).split(';');
  const params: Record<string, string> = {};
  for (const p of head.slice(1)) {
    const eq = p.indexOf('=');
    if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, '');
  }
  return { name: head[0]!.toUpperCase(), params, value: line.slice(colon + 1) };
}

function unescapeText(v: string): string {
  return v.replace(/\\([nN,;\\])/g, (_m, c: string) => (c === 'n' || c === 'N' ? '\n' : c));
}

interface When { ms: number; allDay: boolean; zone: string }

/** One DTSTART / DTEND / EXDATE / RECURRENCE-ID value. */
function parseWhen(value: string, params: Record<string, string>, fallbackZone: string): When | null {
  const v = value.trim();
  if (params['VALUE'] === 'DATE' || /^\d{8}$/.test(v)) {
    const dt = DateTime.fromFormat(v.slice(0, 8), 'yyyyLLdd', { zone: fallbackZone });
    return dt.isValid ? { ms: dt.startOf('day').toMillis(), allDay: true, zone: fallbackZone } : null;
  }
  const m = /^(\d{8}T\d{6})(Z?)$/.exec(v);
  if (!m) return null;
  if (m[2] === 'Z') {
    const dt = DateTime.fromFormat(m[1]!, "yyyyLLdd'T'HHmmss", { zone: 'utc' });
    return dt.isValid ? { ms: dt.toMillis(), allDay: false, zone: 'UTC' } : null;
  }
  const tzid = params['TZID'];
  let zone = fallbackZone;
  if (tzid && DateTime.local().setZone(tzid).isValid) zone = tzid; // an unknown (for example Windows) name falls back
  const dt = DateTime.fromFormat(m[1]!, "yyyyLLdd'T'HHmmss", { zone });
  return dt.isValid ? { ms: dt.toMillis(), allDay: false, zone } : null;
}

/** An ISO 8601 duration such as PT1H30M, P1D or P1W, in milliseconds. */
function parseDuration(v: string): number | null {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(v.trim());
  if (!m) return null;
  const n = (s: string | undefined): number => (s ? Number(s) : 0);
  const ms = ((n(m[2]) * 7 + n(m[3])) * 24 * 3600 + n(m[4]) * 3600 + n(m[5]) * 60 + n(m[6])) * 1000;
  return m[1] === '-' ? -ms : ms;
}

export function parseIcs(text: string, localZone: string): IcsParsed {
  const lines = unfold(text);
  let calName: string | null = null;
  let calZone = localZone;
  const events: IcsEvent[] = [];

  let i = 0;
  // Calendar-level properties come before the first event.
  for (; i < lines.length && lines[i]!.toUpperCase() !== 'BEGIN:VEVENT'; i++) {
    const p = parseProp(lines[i]!);
    if (!p) continue;
    if (p.name === 'X-WR-CALNAME') calName = unescapeText(p.value).trim() || null;
    if (p.name === 'X-WR-TIMEZONE' && DateTime.local().setZone(p.value.trim()).isValid) calZone = p.value.trim();
  }

  let cur: Prop[] | null = null;
  let depth = 0; // nested components (alarms) inside an event are skipped
  for (; i < lines.length; i++) {
    const line = lines[i]!;
    const up = line.toUpperCase();
    if (up === 'BEGIN:VEVENT') { cur = []; depth = 0; continue; }
    if (cur === null) continue;
    if (up.startsWith('BEGIN:')) { depth++; continue; }
    if (up === 'END:VEVENT') {
      const ev = buildEvent(cur, calZone);
      if (ev) events.push(ev);
      cur = null;
      if (events.length >= ICS_MAX_EVENTS) break;
      continue;
    }
    if (up.startsWith('END:')) { depth = Math.max(0, depth - 1); continue; }
    if (depth > 0) continue;
    const p = parseProp(line);
    if (p) cur.push(p);
  }
  return { name: calName, events };
}

function buildEvent(props: Prop[], zone: string): IcsEvent | null {
  const first = (name: string): Prop | undefined => props.find((p) => p.name === name);
  const cancelled = first('STATUS')?.value.trim().toUpperCase() === 'CANCELLED';
  // A cancelled event is dropped, except a cancelled occurrence of a repeating one: its day must be skipped.
  if (cancelled && !first('RECURRENCE-ID')) return null;
  const uid = first('UID')?.value.trim();
  const dtStart = first('DTSTART');
  if (!uid || !dtStart) return null;
  const start = parseWhen(dtStart.value, dtStart.params, zone);
  if (!start) return null;

  let endTs: number | null = null;
  const dtEnd = first('DTEND');
  const dur = first('DURATION');
  if (dtEnd) {
    const end = parseWhen(dtEnd.value, dtEnd.params, zone);
    if (end && end.ms >= start.ms) endTs = end.ms;
  } else if (dur) {
    const ms = parseDuration(dur.value);
    if (ms !== null && ms >= 0) endTs = start.ms + ms;
  } else if (start.allDay) {
    endTs = DateTime.fromMillis(start.ms, { zone: start.zone }).plus({ days: 1 }).toMillis();
  }

  const day = (w: When): string => DateTime.fromMillis(w.ms, { zone: start.zone }).toISODate() ?? '';

  const rruleRaw = first('RRULE')?.value.trim() ?? '';
  const rrule = rruleRaw && isValidRrule(rruleRaw) ? rruleRaw : null;

  const exdates: string[] = [];
  for (const p of props) {
    if (p.name !== 'EXDATE') continue;
    for (const part of p.value.split(',')) {
      const w = parseWhen(part, { ...p.params, ...(start.allDay ? { VALUE: 'DATE' } : {}) }, start.zone);
      if (w) exdates.push(day(w));
    }
  }

  const rid = first('RECURRENCE-ID');
  let recurrenceDay: string | null = null;
  if (rid) {
    const w = parseWhen(rid.value, rid.params, start.zone);
    if (!w) return null;
    recurrenceDay = day(w);
  }

  const text = (name: string): string | null => {
    const v = first(name);
    const t = v ? unescapeText(v.value).trim() : '';
    return t ? t : null;
  };

  return {
    uid,
    recurrenceDay,
    ...(cancelled ? { cancelled: true } : {}),
    title: text('SUMMARY') ?? '(no title)',
    startTs: start.ms,
    endTs,
    tz: start.zone,
    allDay: start.allDay,
    rrule: recurrenceDay ? null : rrule,
    exdates: [...new Set(exdates)],
    location: text('LOCATION'),
    notes: text('DESCRIPTION'),
  };
}
