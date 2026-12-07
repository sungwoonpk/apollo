import { beforeEach, describe, expect, it } from 'vitest';
import { openDb } from '../db/connection';
import { migrate } from '../db/migrate';
import { createRepos, type Repos } from '../db/repos/index';
import { buildWorkspaceHandlers } from '../ipc/handlers/workspace';
import { trackLocalEdits } from './outbox';

/**
 * I7.3: local creates, edits and deletes on a two-way calendar queue push
 * operations. I7.6: undo of a synced delete restores locally and re-pushes.
 */
const CAL = 'google:cal-1';
const START = Date.UTC(2026, 10, 9, 17, 0);
let raw: Repos;
let repos: Repos;

beforeEach(() => {
  const db = openDb(':memory:');
  migrate(db);
  raw = createRepos(db);
  repos = { ...raw, events: trackLocalEdits({ events: raw.events, sync: raw.sync, isPushable: (id) => id === CAL }) };
});

const handlers = () => buildWorkspaceHandlers({ repos, tz: () => 'UTC', openWorkspace: () => undefined, log: () => undefined });
const ops = () => raw.sync.pending(CAL).map((o) => o.op);

/** An event that already exists on Google. */
function synced(title = 'Review') {
  return raw.events.create({ title, startTs: START, endTs: START + 3_600_000, tz: 'UTC', calendarId: CAL, remoteId: 'r1', etag: 'e1', syncStatus: 'synced' });
}

function local(calendarId = 'default') {
  return raw.events.create({ title: 'Review', startTs: START, endTs: START + 3_600_000, tz: 'UTC', calendarId });
}

describe('local writes on a two-way calendar', () => {
  it('queues a create for a new event', () => {
    const ev = repos.events.create({ title: 'New', startTs: START, endTs: null, tz: 'UTC', calendarId: CAL });
    expect(ops()).toEqual(['create']);
    expect(ev.syncStatus).toBe('local-dirty');
  });

  it('queues nothing for a local calendar', () => {
    const ev = repos.events.create({ title: 'New', startTs: START, endTs: null, tz: 'UTC' });
    repos.events.update(ev.id, { title: 'Renamed' });
    repos.events.softDelete(ev.id);
    expect(raw.sync.allPending()).toHaveLength(0);
  });

  it('queues one update however many times a synced event is edited', () => {
    const ev = synced();
    repos.events.update(ev.id, { title: 'A' });
    repos.events.update(ev.id, { title: 'B' });
    expect(ops()).toEqual(['update']);
  });

  it('does not add an update while the create is still unsent', () => {
    const ev = repos.events.create({ title: 'New', startTs: START, endTs: null, tz: 'UTC', calendarId: CAL });
    repos.events.update(ev.id, { title: 'Renamed' });
    expect(ops()).toEqual(['create']);
  });

  it('queues a delete that carries the remote identity, replacing an unsent update', () => {
    const ev = synced();
    repos.events.update(ev.id, { title: 'A' });
    repos.events.softDelete(ev.id);
    const pending = raw.sync.pending(CAL);
    expect(pending.map((o) => o.op)).toEqual(['delete']);
    expect(pending[0]!.payload).toEqual({ remoteId: 'r1', etag: 'e1' });
  });

  it('sends nothing for an event deleted before it was ever pushed', () => {
    const ev = repos.events.create({ title: 'New', startTs: START, endTs: null, tz: 'UTC', calendarId: CAL });
    repos.events.softDelete(ev.id);
    expect(ops()).toEqual([]);
  });

  it('queues an update for a single-occurrence exdate and for its removal', () => {
    const ev = synced();
    repos.events.addExdate(ev.id, '2026-11-16');
    expect(ops()).toEqual(['update']);
    raw.sync.clearAll();
    repos.events.removeExdate(ev.id, '2026-11-16');
    expect(ops()).toEqual(['update']);
  });

  it('queues a create for each event reassigned onto it', () => {
    local('work');
    local('work');
    expect(repos.events.reassignCalendar('work', CAL)).toBe(2);
    expect(ops()).toEqual(['create', 'create']);
  });
});

describe('undo of a synced change (I7.6)', () => {
  it('cancels an unsent delete and keeps the same remote event', () => {
    const ev = synced();
    handlers()['events.delete']({ id: ev.id, scope: 'all' });
    handlers()['undo.latest']();
    expect(ops()).toEqual(['update']);
    expect(raw.events.get(ev.id)).toMatchObject({ deletedAt: null, remoteId: 'r1', etag: 'e1' });
  });

  it('re-pushes a create when the delete was already sent', () => {
    const ev = synced();
    handlers()['events.delete']({ id: ev.id, scope: 'all' });
    raw.sync.clearAll(); // flushed
    handlers()['undo.latest']();
    expect(ops()).toEqual(['create']);
    expect(raw.events.get(ev.id)).toMatchObject({ deletedAt: null, remoteId: null, etag: null });
  });

  it('queues the remote delete when a create is undone after it was sent', () => {
    const created = handlers()['events.create']({ title: 'New', startIso: '2026-11-09T17:00:00', tz: 'UTC', calendarId: CAL });
    raw.sync.clearAll();
    raw.events.update(created.id, { remoteId: 'r9', etag: 'e9', syncStatus: 'synced' });
    handlers()['undo.latest']();
    expect(raw.sync.pending(CAL).map((o) => [o.op, o.payload])).toEqual([['delete', { remoteId: 'r9', etag: 'e9' }]]);
  });
});

describe('moving across the local/synced boundary', () => {
  const move = (id: string, calendarId: string) => handlers()['events.update']({ id, patch: { calendarId }, scope: 'all' });

  it('onto a two-way calendar queues a remote create', () => {
    const ev = local();
    move(ev.id, CAL);
    expect(ops()).toEqual(['create']);
  });

  it('off a two-way calendar queues a remote delete and drops the remote identity', () => {
    const ev = synced();
    move(ev.id, 'default');
    expect(raw.sync.pending(CAL).map((o) => o.payload)).toEqual([{ remoteId: 'r1', etag: 'e1' }]);
    expect(raw.events.get(ev.id)).toMatchObject({ calendarId: 'default', remoteId: null, etag: null, syncStatus: null });
  });

  it('undo of an unsent move off keeps the same remote event', () => {
    const ev = synced();
    move(ev.id, 'default');
    handlers()['undo.latest']();
    expect(ops()).toEqual(['update']);
    expect(raw.events.get(ev.id)).toMatchObject({ calendarId: CAL, remoteId: 'r1', etag: 'e1' });
  });

  it('undo of a sent move off creates the remote copy again', () => {
    const ev = synced();
    move(ev.id, 'default');
    raw.sync.clearAll();
    handlers()['undo.latest']();
    expect(ops()).toEqual(['create']);
  });

  it('undo of an unsent move onto leaves nothing to send', () => {
    const ev = local();
    move(ev.id, CAL);
    handlers()['undo.latest']();
    expect(raw.sync.allPending()).toHaveLength(0);
    expect(raw.events.get(ev.id)?.calendarId).toBe('default');
  });
});
