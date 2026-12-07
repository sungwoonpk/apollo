import { beforeEach, describe, expect, it } from 'vitest';
import { defaultSettings, type ToolCtx } from '@apollo/shared';
import { openDb } from '../db/connection';
import { migrate } from '../db/migrate';
import { createRepos, type Repos } from '../db/repos/index';
import { buildHandlers } from '../ipc/handlers/index';
import { buildWorkspaceHandlers } from '../ipc/handlers/workspace';
import { createCalendarTools } from '../tools/calendar';
import { isPushable, isReadOnlyCalendar } from './access';

/** I7.2 and I7.6: a read-only calendar rejects local changes with a clear message. */
const RO = 'google:holidays';
const START = Date.UTC(2026, 10, 9, 17, 0);
let repos: Repos;

beforeEach(() => {
  const db = openDb(':memory:');
  migrate(db);
  repos = createRepos(db);
});

const isReadOnly = (id: string) => id === RO;
const handlers = (defaultCalendarId = 'default') =>
  buildWorkspaceHandlers({
    repos, tz: () => 'UTC', openWorkspace: () => undefined, log: () => undefined,
    isReadOnlyCalendar: isReadOnly, defaultCalendarId: () => defaultCalendarId,
  });
const event = (calendarId: string, rrule: string | null = null) =>
  repos.events.create({ title: 'Holiday', startTs: START, endTs: START + 3_600_000, tz: 'UTC', calendarId, rrule });
const ctx = { now: () => new Date(START), tz: 'UTC', convId: 'c', turnId: 't', taint: false, userUtterances: [], source: 'text' } as ToolCtx;
const tool = (name: string, defaultCalendarId = 'default') =>
  createCalendarTools({ events: repos.events, undo: repos.undo, defaultCalendarId: () => defaultCalendarId, isReadOnlyCalendar: isReadOnly })
    .find((t) => t.name === name)!;

describe('Workspace edits', () => {
  it('refuses to edit or delete an event on a read-only calendar', () => {
    const ev = event(RO);
    expect(() => handlers()['events.update']({ id: ev.id, patch: { title: 'X' }, scope: 'all' })).toThrow(/read-only/i);
    expect(() => handlers()['events.delete']({ id: ev.id, scope: 'all' })).toThrow(/read-only/i);
    expect(repos.events.get(ev.id)).toMatchObject({ title: 'Holiday', deletedAt: null });
  });

  it('refuses to create an event there, by request or by default', () => {
    const req = { title: 'X', startIso: '2026-11-09T17:00:00', tz: 'UTC' };
    expect(() => handlers()['events.create']({ ...req, calendarId: RO })).toThrow(/read-only/i);
    expect(() => handlers(RO)['events.create'](req)).toThrow(/read-only/i);
    expect(repos.events.allActive()).toHaveLength(0);
  });
});

describe("a card's delete button", () => {
  it('is refused for an event on a read-only calendar', async () => {
    const ev = event(RO);
    const all = buildHandlers({ repos, isReadOnlyCalendar: isReadOnly } as unknown as Parameters<typeof buildHandlers>[0]);
    await expect(async () => all['data.mutate']!({ op: 'deleteEvent', id: ev.id }, undefined as never)).rejects.toThrow(/read-only/i);
    expect(repos.events.get(ev.id)?.deletedAt).toBeNull();
  });
});

describe('calendar tools', () => {
  it('report an error and change nothing', async () => {
    const ev = event(RO);
    expect((await tool('calendar.update').execute({ id: ev.id, scope: 'all', title: 'X' }, ctx)).llmText).toMatch(/^ERROR .*read-only/);
    expect((await tool('calendar.delete').execute({ id: ev.id, scope: 'all' }, ctx)).llmText).toMatch(/^ERROR .*read-only/);
    expect((await tool('calendar.create', RO).execute({ title: 'X', startIso: '2026-11-09T17:00:00', tz: 'UTC' }, ctx)).llmText).toMatch(/^ERROR .*read-only/);
    expect(repos.events.allActive().map((e) => e.title)).toEqual(['Holiday']);
  });

  it('keeps an edited single occurrence on the calendar of its series', async () => {
    const ev = event('work', 'FREQ=DAILY');
    await tool('calendar.update').execute({ id: ev.id, scope: 'single', occurrenceDateIso: '2026-11-10', title: 'Moved' }, ctx);
    expect(repos.events.allActive().find((e) => e.title === 'Moved')?.calendarId).toBe('work');
  });
});

describe('access rules', () => {
  const settings = (direction: 'read-only' | 'two-way') => {
    const s = defaultSettings();
    s.calendars.active.push({ id: 'google:me', name: 'Me', color: '#4C8BF5', kind: 'google', readOnly: false });
    s.calendars.active.push({ id: RO, name: 'Holidays', color: '#4C8BF5', kind: 'google', readOnly: true });
    s.googleCalendar = { enabled: true, syncedCalendarIds: ['google:me', RO], direction, lastSyncTs: null };
    return s;
  };

  it('pushes only writable calendars while sync is two-way', () => {
    expect(isPushable(settings('two-way'), 'google:me')).toBe(true);
    expect(isPushable(settings('two-way'), RO)).toBe(false);
    expect(isPushable(settings('two-way'), 'default')).toBe(false);
    expect(isPushable(settings('read-only'), 'google:me')).toBe(false);
  });

  it('treats every Google calendar as read-only while sync is read-only', () => {
    expect(isReadOnlyCalendar(settings('read-only'), 'google:me')).toBe(true);
    expect(isReadOnlyCalendar(settings('read-only'), 'default')).toBe(false);
  });
});
