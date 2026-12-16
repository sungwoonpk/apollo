import { beforeEach, describe, expect, it } from 'vitest';
import { openDb } from '../db/connection';
import { migrate } from '../db/migrate';
import { createRepos, type Repos } from '../db/repos/index';
import { syncIcsCalendar, type IcsSyncDeps } from './icsSync';

let repos: Repos;
let body = '';
const deps = (): IcsSyncDeps => ({ repos, fetchIcs: async () => ({ ok: true, text: body }), localZone: 'UTC' });
const cal = { id: 'ics-1', url: 'https://example.com/a.ics' };

const ics = (...events: string[]): string => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nX-WR-CALNAME:Team\r\n${events.map((e) => `BEGIN:VEVENT\r\n${e}\r\nEND:VEVENT\r\n`).join('')}END:VCALENDAR\r\n`;

beforeEach(() => {
  const db = openDb(':memory:');
  migrate(db);
  repos = createRepos(db);
});

describe('syncIcsCalendar', () => {
  it('adds events, updates changed ones, and removes ones that left the link', async () => {
    body = ics('UID:a\r\nSUMMARY:One\r\nDTSTART:20261215T150000Z', 'UID:b\r\nSUMMARY:Two\r\nDTSTART:20261216T150000Z');
    expect(await syncIcsCalendar(deps(), cal)).toEqual({ ok: true, count: 2, name: 'Team' });
    expect(repos.events.listByCalendar('ics-1').map((e) => e.title).sort()).toEqual(['One', 'Two']);

    body = ics('UID:a\r\nSUMMARY:One (moved)\r\nDTSTART:20261215T160000Z');
    expect(await syncIcsCalendar(deps(), cal)).toMatchObject({ ok: true, count: 1 });
    const rows = repos.events.listByCalendar('ics-1');
    expect(rows.map((e) => e.title)).toEqual(['One (moved)']);
    expect(rows[0]!.startTs).toBe(Date.UTC(2026, 11, 15, 16));
  });

  it('keeps the same row when nothing changed', async () => {
    body = ics('UID:a\r\nSUMMARY:One\r\nDTSTART:20261215T150000Z');
    await syncIcsCalendar(deps(), cal);
    const before = repos.events.listByCalendar('ics-1')[0]!;
    await syncIcsCalendar(deps(), cal);
    const after = repos.events.listByCalendar('ics-1')[0]!;
    expect(after.id).toBe(before.id);
    expect(after.updatedAt).toBe(before.updatedAt);
  });

  it('turns a changed occurrence into its own event and skips that day in the repeat', async () => {
    body = ics(
      'UID:r\r\nSUMMARY:Standup\r\nDTSTART:20261207T093000Z\r\nRRULE:FREQ=WEEKLY;BYDAY=MO',
      'UID:r\r\nRECURRENCE-ID:20261214T093000Z\r\nSUMMARY:Standup (moved)\r\nDTSTART:20261214T130000Z',
    );
    await syncIcsCalendar(deps(), cal);
    const rows = repos.events.listByCalendar('ics-1');
    expect(rows).toHaveLength(2);
    expect(rows.find((e) => e.rrule)!.exdates).toEqual(['2026-12-14']);
    expect(rows.find((e) => !e.rrule)!.title).toBe('Standup (moved)');
  });

  it('skips a cancelled occurrence of a repeating event, without making an event of it', async () => {
    body = ics(
      'UID:r\r\nSUMMARY:Standup\r\nDTSTART:20261207T093000Z\r\nRRULE:FREQ=WEEKLY;BYDAY=MO',
      'UID:r\r\nRECURRENCE-ID:20261214T093000Z\r\nSTATUS:CANCELLED\r\nSUMMARY:Standup\r\nDTSTART:20261214T093000Z',
    );
    await syncIcsCalendar(deps(), cal);
    const rows = repos.events.listByCalendar('ics-1');
    expect(rows).toHaveLength(1);
    expect(rows[0]!.exdates).toEqual(['2026-12-14']);
  });

  it('does not touch other calendars and reports a link that is not a calendar or cannot be read', async () => {
    const mine = repos.events.create({ title: 'Mine', startTs: 1, tz: 'UTC', calendarId: 'default' });
    body = ics('UID:a\r\nSUMMARY:One\r\nDTSTART:20261215T150000Z');
    await syncIcsCalendar(deps(), cal);
    body = ics();
    await syncIcsCalendar(deps(), cal);
    expect(repos.events.listByCalendar('ics-1')).toHaveLength(0);
    expect(repos.events.get(mine.id)).not.toBeNull();
    expect(repos.events.listByCalendar('default')).toHaveLength(1);

    body = '<html>not a calendar</html>';
    expect(await syncIcsCalendar(deps(), cal)).toEqual({ ok: false, error: 'notCalendar' });
    expect(await syncIcsCalendar({ ...deps(), fetchIcs: async () => ({ ok: false, error: 'unreachable' }) }, cal)).toEqual({ ok: false, error: 'unreachable' });
  });
});
