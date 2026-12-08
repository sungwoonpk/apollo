import { beforeEach, describe, expect, it } from 'vitest';
import { defaultSettings, type Settings } from '@apollo/shared';
import { openDb } from '../db/connection';
import { migrate } from '../db/migrate';
import { createRepos, type Repos } from '../db/repos/index';
import { createGoogleClient } from './googleClient';
import { createGCalModule } from './module';
import { trackLocalEdits } from './outbox';
import { createSyncEngine, type ConflictInfo } from './syncEngine';
import { GRejectedError, type GCalListEntry, type GEvent, type GEventsPage, type GoogleCalendarClient } from './types';

/** One request Google will not take, and one whose answer never arrives. */
const CAL = 'google:cal-1';
const START = Date.UTC(2026, 6, 15, 9);

class FakeGoogle implements GoogleCalendarClient {
  events = new Map<string, GEvent>();
  attempts: string[] = [];
  refuse = new Set<string>(); // titles answered with 400
  offline = new Set<string>(); // titles that never reach Google
  loseAnswer = false; // the next insert is stored, then the connection drops
  async listCalendars(): Promise<GCalListEntry[]> { return []; }
  async listEvents(): Promise<GEventsPage> { return { items: [...this.events.values()] }; }
  async insertEvent(_c: string, body: Partial<GEvent>): Promise<GEvent> {
    this.attempts.push(body.summary!);
    if (this.offline.has(body.summary!)) throw new Error('fetch failed');
    if (this.refuse.has(body.summary!)) throw new GRejectedError('insertEvent', 400);
    if (this.events.has(body.id!)) throw new GRejectedError('insertEvent', 409);
    const stored = { ...body, etag: `etag-${this.events.size}`, status: 'confirmed' } as GEvent;
    this.events.set(stored.id, stored);
    if (this.loseAnswer) {
      this.loseAnswer = false;
      throw new Error('fetch failed');
    }
    return stored;
  }
  async patchEvent(): Promise<GEvent> { throw new Error('unused'); }
  async deleteEvent(): Promise<void> { throw new Error('unused'); }
}

let raw: Repos;
let local: Repos['events'];
let google: FakeGoogle;
let conflicts: ConflictInfo[];

beforeEach(() => {
  const db = openDb(':memory:');
  migrate(db);
  raw = createRepos(db);
  let tick = 0; // keeps the queue in the order of the calls
  local = trackLocalEdits({ events: raw.events, sync: raw.sync, isPushable: (id) => id === CAL, now: () => ++tick });
  google = new FakeGoogle();
  conflicts = [];
});

const create = (title: string) => local.create({ title, startTs: START, endTs: START + 3_600_000, tz: 'UTC', calendarId: CAL });
const engine = () =>
  createSyncEngine({
    client: google, events: raw.events, sync: raw.sync, syncedCalendars: () => [CAL],
    directionOf: () => 'two-way', now: () => 1_800_000_000_000, onConflict: (c) => conflicts.push(c),
  });

describe('a request Google refuses', () => {
  it('does not hold back the requests queued behind it, and is kept', async () => {
    const bad = create('Bad');
    create('Good');
    google.refuse.add('Bad');
    await engine().push(CAL);
    expect(google.attempts).toEqual(['Bad', 'Good']);
    expect(raw.sync.pending(CAL).map((o) => o.eventId)).toEqual([bad.id]);
  });

  it('is told apart from a lost connection, which still stops the flush', async () => {
    create('First');
    create('Second');
    google.offline.add('First');
    await engine().push(CAL);
    expect(google.attempts).toEqual(['First']);
    expect(raw.sync.pending(CAL)).toHaveLength(2);
  });

  it('is reported by the module', async () => {
    const settings: { value: Settings } = { value: defaultSettings() };
    settings.value.googleCalendar = { enabled: true, syncedCalendarIds: [CAL], direction: 'two-way', lastSyncTs: null };
    const states: Array<{ status: string; message?: string }> = [];
    create('Bad');
    google.refuse.add('Bad');
    const module = createGCalModule({
      repos: raw,
      getSettings: () => settings.value,
      setSettings: (s) => { settings.value = s; },
      makeClient: () => google,
      pushState: (s) => states.push(s),
    });
    await module.sync();
    expect(states.at(-1)).toMatchObject({ status: 'error', message: 'rejected' });
  });
});

describe('a create whose answer was lost', () => {
  it('is linked to the event already on Google, not duplicated', async () => {
    const ev = create('Review');
    google.loseAnswer = true;
    await engine().push(CAL);
    await engine().runSync(CAL);
    expect(raw.events.allActive().map((e) => e.id)).toEqual([ev.id]);
    expect(raw.events.get(ev.id)).toMatchObject({ remoteId: [...google.events.keys()][0], syncStatus: 'synced' });
    expect(raw.sync.pending(CAL)).toHaveLength(0);
    expect(conflicts).toHaveLength(0);
  });

  it('is recognised for an all-day event too', async () => {
    const day = Date.UTC(2026, 6, 15, 7); // midnight in Los Angeles
    local.create({ title: 'Offsite', startTs: day, endTs: null, tz: 'America/Los_Angeles', allDay: true, calendarId: CAL });
    google.loseAnswer = true;
    await engine().push(CAL);
    await engine().runSync(CAL);
    expect(raw.events.allActive()).toHaveLength(1);
    expect(raw.sync.pending(CAL)).toHaveLength(0);
    expect(conflicts).toHaveLength(0);
  });

  it('raises a conflict when the two copies no longer match (I7.5)', async () => {
    const ev = create('Review');
    google.loseAnswer = true;
    await engine().push(CAL);
    local.update(ev.id, { title: 'Renamed here' });
    await engine().pull(CAL);
    expect(raw.events.allActive().map((e) => e.id)).toEqual([ev.id]);
    expect(conflicts.map((c) => [c.local.title, c.remote.title])).toEqual([['Renamed here', 'Review']]);
    expect(raw.sync.pending(CAL)).toHaveLength(0);
  });
});

describe('which answers count as a refusal', () => {
  const insert = (status: number, body = '{}') =>
    createGoogleClient({
      http: {} as never,
      getAccessToken: async () => 'token',
      fetchFn: (async () => new Response(body, { status })) as typeof fetch,
    }).insertEvent('cal-1', {});

  it.each([400, 403, 404, 409])('%i is one', async (status) => {
    await expect(insert(status)).rejects.toBeInstanceOf(GRejectedError);
  });

  it.each([401, 408, 429, 500, 503])('%i is worth waiting out', async (status) => {
    await expect(insert(status)).rejects.not.toBeInstanceOf(GRejectedError);
  });

  it('a 403 for rate limits is worth waiting out', async () => {
    const body = JSON.stringify({ error: { errors: [{ reason: 'rateLimitExceeded' }] } });
    await expect(insert(403, body)).rejects.not.toBeInstanceOf(GRejectedError);
  });
});
