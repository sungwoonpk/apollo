import { newId } from '@apollo/shared';
import { type EventInput, type EventRow, type EventsRepo } from '../db/repos/events';
import { type SyncQueueOp, type SyncRepo } from '../db/repos/sync';

/**
 * I7.3 outbox: the events repo every local surface writes through (UI, tools,
 * undo). Each write on a two-way calendar leaves the matching push operation in
 * sync_queue, so no caller has to remember to. The sync engine and disconnect
 * must use the plain repo, or pulled changes would be pushed straight back.
 */
export interface OutboxDeps {
  events: EventsRepo;
  sync: SyncRepo;
  /** True for a calendar whose local changes go to Google (synced, writable, two-way). */
  isPushable: (calendarId: string) => boolean;
  now?: () => number;
}

export function trackLocalEdits(deps: OutboxDeps): EventsRepo {
  const { events, sync, isPushable } = deps;
  const now = deps.now ?? Date.now;

  function queue(calendarId: string, eventId: string, op: SyncQueueOp['op'], payload: SyncQueueOp['payload'] = null): void {
    sync.enqueue({ opId: newId(), calendarId, eventId, op, payload, createdAt: now() });
  }

  const pendingFor = (eventId: string, calendarId: string): SyncQueueOp[] =>
    sync.pending(calendarId).filter((o) => o.eventId === eventId);

  /** The event stops being on `row.calendarId`: deleted, or moved elsewhere. */
  function leave(row: EventRow): void {
    if (!isPushable(row.calendarId)) return;
    for (const o of pendingFor(row.id, row.calendarId)) if (o.op !== 'delete') sync.dequeue(o.opId);
    if (row.remoteId && row.etag) queue(row.calendarId, row.id, 'delete', { remoteId: row.remoteId, etag: row.etag });
  }

  /** The event appears on its calendar: created, restored, or moved onto it. */
  function arrive(id: string): void {
    const row = events.get(id);
    if (!row || !isPushable(row.calendarId)) return;
    const unsent = pendingFor(id, row.calendarId).find((o) => o.op === 'delete');
    if (unsent) {
      // Google still has it: drop the delete and send the local state over it.
      const { remoteId, etag } = unsent.payload as { remoteId: string; etag: string };
      sync.dequeue(unsent.opId);
      events.update(id, { remoteId, etag, syncStatus: 'local-dirty' });
      queue(row.calendarId, id, 'update');
    } else {
      events.update(id, { remoteId: null, etag: null, syncStatus: 'local-dirty' });
      queue(row.calendarId, id, 'create');
    }
  }

  /** The event was edited where it is. */
  function changed(id: string): void {
    const row = events.get(id);
    if (!row || row.deletedAt || !isPushable(row.calendarId)) return;
    // An unsent create or update reads the row when it is pushed, so it already covers this edit.
    if (pendingFor(id, row.calendarId).some((o) => o.op !== 'delete')) return;
    if (!row.remoteId || !row.etag) {
      queue(row.calendarId, id, 'create');
      return;
    }
    events.update(id, { syncStatus: 'local-dirty' });
    queue(row.calendarId, id, 'update');
  }

  function update(id: string, patch: Partial<EventInput>): EventRow | null {
    const before = events.get(id);
    const after = events.update(id, patch);
    if (!before || !after) return after;
    if (before.calendarId === after.calendarId) {
      changed(id);
    } else {
      leave(before);
      // The remote identity belongs to the calendar the event just left.
      events.update(id, { remoteId: null, etag: null, syncStatus: null });
      arrive(id);
    }
    return events.get(id);
  }

  return {
    ...events,
    update,
    create(input: EventInput): EventRow {
      const row = events.create(input);
      arrive(row.id);
      return events.get(row.id) ?? row;
    },
    softDelete(id: string): boolean {
      const before = events.get(id);
      const done = events.softDelete(id);
      if (done && before) leave(before);
      return done;
    },
    restore(id: string): boolean {
      const before = events.get(id);
      const done = events.restore(id);
      if (done && before?.deletedAt) arrive(id);
      return done;
    },
    addExdate(id: string, dateIso: string): boolean {
      const done = events.addExdate(id, dateIso);
      if (done) changed(id);
      return done;
    },
    removeExdate(id: string, dateIso: string): boolean {
      const done = events.removeExdate(id, dateIso);
      if (done) changed(id);
      return done;
    },
    reassignCalendar(from: string, to: string): number {
      const moving = events.allActive().filter((e) => e.calendarId === from);
      for (const e of moving) update(e.id, { calendarId: to });
      return moving.length;
    },
  };
}
