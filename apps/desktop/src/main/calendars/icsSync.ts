import { type EventRow } from '../db/repos/events';
import { type Repos } from '../db/repos/index';
import { type IcsFetchResult } from '../net/icsFetch';
import { parseIcs, type IcsEvent } from './ics';

/**
 * Brings the events of a calendar read from a link up to date: new ones are
 * added, changed ones updated, and ones that left the link removed. Events are
 * matched by the link's own id (UID), kept in `remoteId`. The calendar is
 * read-only, so nothing here ever goes back to the link.
 */
export interface IcsSyncDeps {
  repos: Pick<Repos, 'events' | 'transact'>;
  fetchIcs: (url: string) => Promise<IcsFetchResult>;
  localZone: string;
}

export type IcsSyncResult = { ok: true; count: number; name: string | null } | { ok: false; error: 'invalidUrl' | 'unreachable' | 'tooLarge' | 'notCalendar' };

const remoteIdOf = (e: IcsEvent): string => (e.recurrenceDay ? `${e.uid}#${e.recurrenceDay}` : e.uid);

function sameFields(row: EventRow, e: IcsEvent): boolean {
  return (
    row.title === e.title && row.startTs === e.startTs && row.endTs === e.endTs && row.tz === e.tz &&
    row.allDay === e.allDay && row.rrule === e.rrule && row.location === e.location && row.notes === e.notes &&
    JSON.stringify([...row.exdates].sort()) === JSON.stringify([...e.exdates].sort())
  );
}

export async function syncIcsCalendar(deps: IcsSyncDeps, cal: { id: string; url: string }): Promise<IcsSyncResult> {
  const fetched = await deps.fetchIcs(cal.url);
  if (!fetched.ok) return fetched;
  if (!/^\s*BEGIN:VCALENDAR/im.test(fetched.text)) return { ok: false, error: 'notCalendar' };
  const parsed = parseIcs(fetched.text, deps.localZone);

  // A changed single occurrence replaces that day of its repeating event.
  const exdatesByUid = new Map<string, string[]>();
  for (const e of parsed.events) {
    if (e.recurrenceDay) exdatesByUid.set(e.uid, [...(exdatesByUid.get(e.uid) ?? []), e.recurrenceDay]);
  }
  const wanted = new Map<string, IcsEvent>();
  for (const e of parsed.events) {
    // A cancelled occurrence only skips its day; it is not an event of its own.
    if (e.cancelled) continue;
    const merged = e.recurrenceDay ? e : { ...e, exdates: [...new Set([...e.exdates, ...(exdatesByUid.get(e.uid) ?? [])])] };
    wanted.set(remoteIdOf(e), merged);
  }

  // All of the writes are one transaction: a read that breaks partway leaves the calendar as it was.
  deps.repos.transact(() => {
    const existing = new Map<string, EventRow>();
    for (const row of deps.repos.events.listByCalendar(cal.id)) if (row.remoteId) existing.set(row.remoteId, row);

    for (const [remoteId, e] of wanted) {
      const row = existing.get(remoteId);
      const fields = { title: e.title, startTs: e.startTs, endTs: e.endTs, tz: e.tz, allDay: e.allDay, rrule: e.rrule, location: e.location, notes: e.notes };
      if (!row) {
        const made = deps.repos.events.create({ ...fields, calendarId: cal.id, remoteId, syncStatus: 'synced' });
        if (e.exdates.length > 0) deps.repos.events.replaceExdates(made.id, e.exdates);
      } else {
        if (sameFields(row, e)) continue;
        deps.repos.events.update(row.id, fields);
        deps.repos.events.replaceExdates(row.id, e.exdates);
      }
    }
    for (const [remoteId, row] of existing) {
      if (!wanted.has(remoteId)) deps.repos.events.softDelete(row.id);
    }
  });
  return { ok: true, count: wanted.size, name: parsed.name };
}
