import { newId, type CalendarCollection, type InvokeReq, type InvokeRes, type Settings } from '@apollo/shared';
import { type Repos } from '../db/repos/index';
import { normalizeIcsUrl, type IcsFetchResult } from '../net/icsFetch';
import { nextColor } from './service';
import { syncIcsCalendar } from './icsSync';

/**
 * Calendars read from a link: adding one, re-reading all of them, and taking
 * one away. They are read-only, so Apollo never writes back to the link.
 */
export interface IcsCalendarsDeps {
  repos: Pick<Repos, 'events' | 'transact'>;
  settings: { get(): Settings; set(next: Settings): unknown };
  fetchIcs: (url: string) => Promise<IcsFetchResult>;
  localZone: string;
  log?: (msg: string) => void;
}

export function createIcsCalendars(deps: IcsCalendarsDeps) {
  // A link that makes the parser or the database throw counts as one that failed, so it never stops the others.
  const sync = async (cal: { id: string; url: string }): ReturnType<typeof syncIcsCalendar> => {
    try {
      return await syncIcsCalendar({ repos: deps.repos, fetchIcs: deps.fetchIcs, localZone: deps.localZone }, cal);
    } catch (e) {
      deps.log?.(`ics sync threw: ${cal.id}: ${e instanceof Error ? e.message : String(e)}`);
      return { ok: false, error: 'unreachable' };
    }
  };

  return {
    async add(req: InvokeReq<'calendars.addIcs'>): Promise<InvokeRes<'calendars.addIcs'>> {
      const url = normalizeIcsUrl(req.url);
      if (!url) return { ok: false, error: 'invalidUrl' };
      const cur = deps.settings.get();
      if (cur.calendars.active.some((c) => c.kind === 'ics' && c.url === url)) return { ok: false, error: 'already' };

      const id = `ics-${newId()}`;
      const r = await sync({ id, url });
      if (!r.ok) {
        // The writes are one transaction, so a broken read leaves nothing; this is only a safety net.
        try {
          deps.repos.events.deleteByCalendar(id);
        } catch (e) {
          deps.log?.(`ics cleanup failed: ${id}: ${e instanceof Error ? e.message : String(e)}`);
        }
        return { ok: false, error: r.error };
      }

      const name = req.name?.trim() || r.name || new URL(url).hostname;
      const cal: CalendarCollection = { id, name, color: nextColor(cur.calendars.active), kind: 'ics', readOnly: true, url };
      // Read the settings again: the first read is older than the network wait.
      const now = deps.settings.get();
      // The same link was added while this one was being read: keep the first, drop this one's events.
      if (now.calendars.active.some((c) => c.kind === 'ics' && c.url === url)) {
        deps.repos.events.deleteByCalendar(id);
        return { ok: false, error: 'already' };
      }
      deps.settings.set({ ...now, calendars: { ...now.calendars, active: [...now.calendars.active, cal] } });
      deps.log?.(`ics calendar added: ${new URL(url).hostname} (${r.count} events)`);
      return { ok: true, id, count: r.count };
    },

    /** Re-read every calendar that comes from a link. One that fails keeps what it had. */
    async refreshAll(): Promise<InvokeRes<'calendars.refreshIcs'>> {
      const links = deps.settings.get().calendars.active.filter((c) => c.kind === 'ics' && c.url);
      let events = 0;
      let calendars = 0;
      for (const c of links) {
        const r = await sync({ id: c.id, url: c.url! });
        // Taken away while it was being read: what was just written belongs to nothing.
        if (!deps.settings.get().calendars.active.some((x) => x.id === c.id)) {
          deps.repos.events.deleteByCalendar(c.id);
          continue;
        }
        if (r.ok) {
          calendars += 1;
          events += r.count;
        } else {
          deps.log?.(`ics refresh failed: ${c.id}: ${r.error}`);
        }
      }
      return { ok: true, calendars, events };
    },

    /** The events of a calendar that is being taken away, so deleting it needs no "move them" step. */
    removeEvents(calendarId: string): void {
      const cal = deps.settings.get().calendars.active.find((c) => c.id === calendarId);
      if (cal?.kind === 'ics') deps.repos.events.deleteByCalendar(calendarId);
    },
  };
}

export type IcsCalendars = ReturnType<typeof createIcsCalendars>;
