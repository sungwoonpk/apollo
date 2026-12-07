import { DateTime } from 'luxon';
import { beforeEach, describe, expect, it } from 'vitest';
import { defaultSettings, type Settings } from '@apollo/shared';
import { openDb } from '../db/connection';
import { migrate } from '../db/migrate';
import { createRepos, type Repos } from '../db/repos/index';
import { createGCalModule } from './module';
import { createSyncEngine, type ConflictInfo } from './syncEngine';
import { trackLocalEdits } from './outbox';
import { GEtagError, type GCalListEntry, type GEvent, type GEventsPage, type GoogleCalendarClient } from './types';

/** What happens when a pull or a push meets a local change that is still queued. */
const CAL = 'google:cal-1';

class MockGoogle implements GoogleCalendarClient {
  pages: GEventsPage[] = [];
  inserted: Array<Partial<GEvent>> = [];
  patched: Array<{ etag: string; body: Partial<GEvent> }> = [];
  deleted: Array<{ remoteId: string; etag: string }> = [];
  staleEtags = new Set<string>();
  duringInsert: (() => void) | null = null;
  duringPatch: (() => void) | null = null;
  async listCalendars(): Promise<GCalListEntry[]> { return []; }
  async listEvents(): Promise<GEventsPage> { return this.pages.shift() ?? { items: [] }; }
  async insertEvent(_c: string, body: Partial<GEvent>): Promise<GEvent> {
    this.inserted.push(body);
    this.duringInsert?.();
    return { ...body, id: 'new-remote', etag: 'etag-inserted' } as GEvent;
  }
  async patchEvent(_c: string, id: string, body: Partial<GEvent>, etag: string): Promise<GEvent> {
    if (this.staleEtags.has(etag)) throw new GEtagError(id);
    this.patched.push({ etag, body });
    this.duringPatch?.();
    return { ...body, id, etag: 'etag-patched' } as GEvent;
  }
  async deleteEvent(_c: string, remoteId: string, etag: string): Promise<void> {
    if (this.staleEtags.has(etag)) throw new GEtagError(remoteId);
    this.deleted.push({ remoteId, etag });
  }
}

let raw: Repos;
let local: Repos['events'];
let google: MockGoogle;
let conflicts: ConflictInfo[];

beforeEach(() => {
  const db = openDb(':memory:');
  migrate(db);
  raw = createRepos(db);
  local = trackLocalEdits({ events: raw.events, sync: raw.sync, isPushable: (id) => id === CAL });
  google = new MockGoogle();
  conflicts = [];
});

const engine = () =>
  createSyncEngine({
    client: google, events: raw.events, sync: raw.sync, syncedCalendars: () => [CAL],
    directionOf: () => 'two-way', now: () => 1_800_000_000_000, onConflict: (c) => conflicts.push(c),
  });

const remote = (over: Partial<GEvent> = {}): GEvent => ({
  id: 'a', etag: 'etag-a', status: 'confirmed', summary: 'Original',
  start: { dateTime: '2026-07-15T09:00:00Z', timeZone: 'UTC' },
  end: { dateTime: '2026-07-15T10:00:00Z', timeZone: 'UTC' },
  ...over,
});

async function pulled() {
  google.pages = [{ items: [remote()], nextSyncToken: 't1' }];
  await engine().pull(CAL);
  return raw.events.getByRemoteId('a')!;
}

describe('pull with an unsent local change', () => {
  it('keeps the local edit when the remote copy has not changed', async () => {
    const row = await pulled();
    local.update(row.id, { title: 'Mine' });
    google.pages = [{ items: [remote()] }];
    await engine().pull(CAL);
    expect(raw.events.get(row.id)?.title).toBe('Mine');
    expect(raw.sync.pending(CAL).map((o) => o.op)).toEqual(['update']);
    expect(conflicts).toHaveLength(0);
  });

  it('raises a conflict when both sides changed (I7.5)', async () => {
    const row = await pulled();
    local.update(row.id, { title: 'Mine' });
    google.pages = [{ items: [remote({ etag: 'etag-b', summary: 'Theirs' })] }];
    await engine().pull(CAL);
    expect(conflicts.map((c) => [c.local.title, c.remote.title])).toEqual([['Mine', 'Theirs']]);
    expect(raw.sync.pending(CAL)).toHaveLength(0);
  });

  it('keeps an edited event as a local one when Google deleted it', async () => {
    const row = await pulled();
    local.update(row.id, { title: 'Mine' });
    google.pages = [{ items: [{ id: 'a', etag: 'etag-b', status: 'cancelled' }] }];
    await engine().pull(CAL);
    expect(raw.events.get(row.id)).toMatchObject({ title: 'Mine', calendarId: 'default', remoteId: null, deletedAt: null });
    expect(raw.sync.pending(CAL)).toHaveLength(0);
  });

  it('does not bring back an event whose delete is still queued', async () => {
    const row = await pulled();
    local.softDelete(row.id);
    google.pages = [{ items: [remote()] }];
    await engine().pull(CAL);
    expect(raw.events.allActive()).toHaveLength(0);
    expect(raw.sync.pending(CAL).map((o) => o.op)).toEqual(['delete']);
  });

  it('drops a queued delete when the event changed on Google afterwards', async () => {
    const row = await pulled();
    local.softDelete(row.id);
    google.pages = [{ items: [remote({ etag: 'etag-b', summary: 'Theirs' })] }];
    await engine().pull(CAL);
    expect(raw.events.allActive().map((e) => e.title)).toEqual(['Theirs']);
    expect(raw.sync.pending(CAL)).toHaveLength(0);
  });

  it('a delete refused for a stale etag brings the remote version back without a conflict card', async () => {
    const row = await pulled();
    local.softDelete(row.id);
    google.staleEtags.add('etag-a');
    google.pages = [{ items: [remote({ etag: 'etag-b', summary: 'Theirs' })] }];
    await engine().push(CAL);
    expect(raw.events.allActive().map((e) => e.title)).toEqual(['Theirs']);
    expect(conflicts).toHaveLength(0);
    expect(raw.sync.pending(CAL)).toHaveLength(0);
  });
});

describe('local changes made while a push is in flight', () => {
  const create = () => local.create({ title: 'Draft', startTs: Date.UTC(2026, 6, 15, 9), endTs: null, tz: 'UTC', calendarId: CAL });

  it('queues the edit made during an insert', async () => {
    const ev = create();
    google.duringInsert = () => void local.update(ev.id, { title: 'Final' });
    await engine().push(CAL);
    expect(raw.sync.pending(CAL).map((o) => o.op)).toEqual(['update']);
    await engine().push(CAL);
    expect(google.patched.at(-1)).toMatchObject({ etag: 'etag-inserted', body: { summary: 'Final' } });
  });

  it('removes the remote copy of an event deleted during its insert', async () => {
    const ev = create();
    google.duringInsert = () => void local.softDelete(ev.id);
    await engine().push(CAL);
    await engine().push(CAL);
    expect(google.deleted).toEqual([{ remoteId: 'new-remote', etag: 'etag-inserted' }]);
  });

  it('deletes with the new etag when the delete happened during an update', async () => {
    const row = await pulled();
    local.update(row.id, { title: 'Mine' });
    google.duringPatch = () => void local.softDelete(row.id);
    await engine().push(CAL);
    google.duringPatch = null;
    await engine().push(CAL);
    expect(google.deleted).toEqual([{ remoteId: 'a', etag: 'etag-patched' }]);
  });
});

describe('conflict resolution through the module', () => {
  function module(settings: { value: Settings }) {
    return createGCalModule({
      repos: raw,
      getSettings: () => settings.value,
      setSettings: (s) => { settings.value = s; },
      makeClient: () => google,
      pushState: () => undefined,
    });
  }

  it('"keep mine" restores every local field and queues it again', async () => {
    const settings = { value: defaultSettings() };
    settings.value.googleCalendar = { enabled: true, syncedCalendarIds: [CAL], direction: 'two-way', lastSyncTs: null };
    const row = await pulled();
    local.update(row.id, { title: 'Mine', location: 'Room 4', notes: 'bring slides' });
    google.pages = [{ items: [remote({ etag: 'etag-b', summary: 'Theirs' })] }];
    const m = module(settings);
    await m.sync();
    m.resolveConflict(row.id, 'mine');
    expect(raw.events.get(row.id)).toMatchObject({ title: 'Mine', location: 'Room 4', notes: 'bring slides', etag: 'etag-b' });
    expect(raw.sync.pending(CAL).map((o) => o.op)).toEqual(['update']);
  });
});

describe('what a patch sends', () => {
  it('clears a removed location, description and recurrence on Google', async () => {
    const row = await pulled();
    local.update(row.id, { location: null, notes: null, rrule: null });
    await engine().push(CAL);
    expect(google.patched[0]!.body).toMatchObject({ location: '', description: '', recurrence: [] });
  });

  it('gives a one-day all-day event an exclusive end on the next day', async () => {
    const start = DateTime.fromISO('2026-07-15', { zone: 'UTC' }).toMillis();
    local.create({ title: 'Holiday', startTs: start, endTs: start + 3_600_000, tz: 'UTC', allDay: true, calendarId: CAL });
    await engine().push(CAL);
    expect(google.inserted[0]).toMatchObject({ start: { date: '2026-07-15' }, end: { date: '2026-07-16' } });
  });
});
