import { beforeEach, describe, expect, it } from 'vitest';
import { defaultSettings, type Settings } from '@apollo/shared';
import { openDb } from '../db/connection';
import { migrate } from '../db/migrate';
import { createRepos, type Repos } from '../db/repos/index';
import { createIcsCalendars } from './icsCalendars';

let repos: Repos;
let settings: Settings;
let text = '';
let ok = true;

const make = () =>
  createIcsCalendars({
    repos,
    settings: { get: () => settings, set: (s) => { settings = s; } },
    fetchIcs: async () => (ok ? { ok: true, text } : { ok: false, error: 'unreachable' }),
    localZone: 'UTC',
  });
const ics = (name: string): string => `BEGIN:VCALENDAR\r\nX-WR-CALNAME:${name}\r\nBEGIN:VEVENT\r\nUID:a\r\nSUMMARY:One\r\nDTSTART:20261215T150000Z\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`;

beforeEach(() => {
  const db = openDb(':memory:');
  migrate(db);
  repos = createRepos(db);
  settings = defaultSettings();
  text = ics('Team');
  ok = true;
});

describe('calendars from a link', () => {
  it('adds a read-only calendar named after the link and loads its events', async () => {
    const r = await make().add({ url: 'webcal://example.com/team.ics' });
    expect(r).toMatchObject({ ok: true, count: 1 });
    const cal = settings.calendars.active.find((c) => c.kind === 'ics')!;
    expect(cal).toMatchObject({ name: 'Team', readOnly: true, url: 'https://example.com/team.ics' });
    expect(repos.events.listByCalendar(cal.id)).toHaveLength(1);
    expect(settings.calendars.defaultCalendarId).toBe('default');
  });

  it('uses the name the person gave, and refuses a link already added or one that is not a link', async () => {
    const c = make();
    await c.add({ url: 'https://example.com/team.ics', name: '  Work  ' });
    expect(settings.calendars.active.find((x) => x.kind === 'ics')!.name).toBe('Work');
    expect(await c.add({ url: 'https://example.com/team.ics' })).toEqual({ ok: false, error: 'already' });
    expect(await c.add({ url: 'ftp://example.com/a.ics' })).toEqual({ ok: false, error: 'invalidUrl' });
  });

  it('adds nothing when the link fails or is not a calendar', async () => {
    ok = false;
    expect(await make().add({ url: 'https://example.com/a.ics' })).toEqual({ ok: false, error: 'unreachable' });
    ok = true;
    text = 'hello';
    expect(await make().add({ url: 'https://example.com/a.ics' })).toEqual({ ok: false, error: 'notCalendar' });
    expect(settings.calendars.active.filter((c) => c.kind === 'ics')).toHaveLength(0);
  });

  it('re-reads every linked calendar, and a failing one keeps its events', async () => {
    const c = make();
    await c.add({ url: 'https://example.com/a.ics' });
    const id = settings.calendars.active.find((x) => x.kind === 'ics')!.id;
    text = ics('Team').replace('SUMMARY:One', 'SUMMARY:One again');
    expect(await c.refreshAll()).toEqual({ ok: true, calendars: 1, events: 1 });
    expect(repos.events.listByCalendar(id)[0]!.title).toBe('One again');
    ok = false;
    expect(await c.refreshAll()).toEqual({ ok: true, calendars: 0, events: 0 });
    expect(repos.events.listByCalendar(id)).toHaveLength(1);
  });

  it('removes the events of a linked calendar, and only of a linked one', async () => {
    const c = make();
    await c.add({ url: 'https://example.com/a.ics' });
    const id = settings.calendars.active.find((x) => x.kind === 'ics')!.id;
    const mine = repos.events.create({ title: 'Mine', startTs: 1, tz: 'UTC' });
    c.removeEvents('default');
    expect(repos.events.get(mine.id)).not.toBeNull();
    c.removeEvents(id);
    expect(repos.events.listByCalendar(id)).toHaveLength(0);
  });

  it('drops the events of a calendar that was taken away while it was being read', async () => {
    const c = createIcsCalendars({
      repos,
      settings: { get: () => settings, set: (s) => { settings = s; } },
      // The calendar is removed from the settings while its link is still being fetched.
      fetchIcs: async () => {
        settings = { ...settings, calendars: { ...settings.calendars, active: settings.calendars.active.filter((x) => x.kind !== 'ics') } };
        return { ok: true, text };
      },
      localZone: 'UTC',
    });
    settings = { ...settings, calendars: { ...settings.calendars, active: [...settings.calendars.active, { id: 'ics-x', name: 'Team', color: '#007AFF', kind: 'ics', readOnly: true, url: 'https://example.com/team.ics' }] } };
    await c.refreshAll();
    expect(repos.events.listByCalendar('ics-x')).toHaveLength(0);
  });

  it('one link that makes the reader throw does not stop the next one', async () => {
    const urls = ['https://example.com/bad.ics', 'https://example.com/good.ics'];
    settings = {
      ...settings,
      calendars: { ...settings.calendars, active: [...settings.calendars.active, ...urls.map((url, i) => ({ id: `ics-${i}`, name: `C${i}`, color: '#007AFF', kind: 'ics' as const, readOnly: true, url }))] },
    };
    const c = createIcsCalendars({
      repos,
      settings: { get: () => settings, set: (s) => { settings = s; } },
      fetchIcs: async (url) => {
        if (url.includes('bad')) throw new Error('boom');
        return { ok: true, text };
      },
      localZone: 'UTC',
    });
    expect(await c.refreshAll()).toEqual({ ok: true, calendars: 1, events: 1 });
  });

  it('a refresh that breaks partway keeps the calendar exactly as it was', async () => {
    const two = (a: string, b: string): string => `BEGIN:VCALENDAR\r\n${[['a', a], ['b', b]].map(([uid, t]) => `BEGIN:VEVENT\r\nUID:${uid}\r\nSUMMARY:${t}\r\nDTSTART:20261215T150000Z\r\nEND:VEVENT\r\n`).join('')}END:VCALENDAR\r\n`;
    text = two('Old A', 'Old B');
    await make().add({ url: 'https://example.com/a.ics' });
    const id = settings.calendars.active.find((c) => c.kind === 'ics')!.id;
    text = two('New A', 'New B');
    let updates = 0;
    const update = repos.events.update.bind(repos.events);
    const flaky = { ...repos, events: Object.assign(Object.create(repos.events) as Repos['events'], { update: (...args: Parameters<Repos['events']['update']>) => {
      updates += 1;
      if (updates === 2) throw new Error('disk full');
      return update(...args);
    } }) };
    const c = createIcsCalendars({ repos: flaky, settings: { get: () => settings, set: (s) => { settings = s; } }, fetchIcs: async () => ({ ok: true, text }), localZone: 'UTC' });
    await c.refreshAll();
    expect(repos.events.listByCalendar(id).map((e) => e.title).sort()).toEqual(['Old A', 'Old B']);
  });

  it('a link that breaks partway through being added leaves none of its events behind', async () => {
    text = `BEGIN:VCALENDAR\r\n${['a', 'b', 'c'].map((uid) => `BEGIN:VEVENT\r\nUID:${uid}\r\nSUMMARY:${uid}\r\nDTSTART:20261215T150000Z\r\nEND:VEVENT\r\n`).join('')}END:VCALENDAR\r\n`;
    let made = 0;
    const create = repos.events.create.bind(repos.events);
    const flaky = { ...repos, events: Object.assign(Object.create(repos.events) as Repos['events'], { create: (...args: Parameters<Repos['events']['create']>) => {
      made += 1;
      if (made === 2) throw new Error('disk full');
      return create(...args);
    } }) };
    const c = createIcsCalendars({ repos: flaky, settings: { get: () => settings, set: (s) => { settings = s; } }, fetchIcs: async () => ({ ok: true, text }), localZone: 'UTC' });
    expect(await c.add({ url: 'https://example.com/a.ics' })).toEqual({ ok: false, error: 'unreachable' });
    expect(made).toBe(2);
    expect(repos.events.allActive().filter((e) => e.calendarId.startsWith('ics-'))).toEqual([]);
  });
});
