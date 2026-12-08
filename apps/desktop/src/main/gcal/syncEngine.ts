import { newId } from '@apollo/shared';
import { type EventsRepo, type EventRow } from '../db/repos/events';
import { type SyncQueueOp, type SyncRepo } from '../db/repos/sync';
import { gEventToInput, remoteCalendarId, rowToGEvent } from './mapping';
import { GEtagError, GRejectedError, type GDateTime, type GEvent, type GoogleCalendarClient } from './types';

/**
 * I7 sync engine: incremental pull (Google syncToken; full resync on 410),
 * two-way push with etag preconditions and conflict capture. Local writes reach
 * the push queue through outbox.ts. All Google access goes through the injected client, so the
 * whole engine is unit-testable with a mock (no real account, no network).
 */
export interface ConflictInfo {
  eventId: string;
  calendarId: string;
  local: { title: string; startTs: number };
  remote: { title: string; startTs: number };
}

export type ConflictStore = Map<string, { snapshot: EventRow; info: ConflictInfo }>;

export interface SyncEngineDeps {
  client: GoogleCalendarClient;
  events: EventsRepo;
  sync: SyncRepo;
  syncedCalendars: () => string[]; // local collection ids ("google:<id>")
  directionOf: (collectionId: string) => 'read-only' | 'two-way';
  now: () => number;
  onConflict?: (c: ConflictInfo) => void;
  /** A queued change that Google refused. It stays queued. */
  onRejected?: () => void;
  /** Open conflicts. Pass one store to every engine, so a later engine can resolve them. */
  conflicts?: ConflictStore;
  log?: (m: string) => void;
}

export function createSyncEngine(deps: SyncEngineDeps) {
  // Captured local snapshots for events currently in conflict (mine vs theirs).
  const conflicts: ConflictStore = deps.conflicts ?? new Map();

  /** `snapshot` is the local version that lost to the remote one now in the events table. */
  function raise(collectionId: string, snapshot: EventRow): void {
    const remote = deps.events.get(snapshot.id);
    if (!remote) return;
    const info: ConflictInfo = {
      eventId: snapshot.id,
      calendarId: collectionId,
      local: { title: snapshot.title, startTs: snapshot.startTs },
      remote: { title: remote.title, startTs: remote.startTs },
    };
    conflicts.set(snapshot.id, { snapshot, info });
    deps.onConflict?.(info);
  }

  /**
   * Records what Google returned for a create or update. The event may have been
   * edited, moved or deleted while the request was in flight.
   */
  function settle(collectionId: string, eventId: string, g: GEvent, sent: Partial<GEvent>): void {
    const row = deps.events.get(eventId);
    if (!row) return;
    const queueAgain = (op: 'update' | 'delete', payload: Record<string, unknown> | null): void =>
      deps.sync.enqueue({ opId: newId(), calendarId: collectionId, eventId, op, payload, createdAt: deps.now() });

    if (row.deletedAt || row.calendarId !== collectionId) {
      // Gone from this calendar meanwhile: remove what was just written, with its current etag.
      for (const o of deps.sync.pending(collectionId)) if (o.eventId === eventId) deps.sync.dequeue(o.opId);
      queueAgain('delete', { remoteId: g.id, etag: g.etag });
      return;
    }
    const edited = JSON.stringify(rowToGEvent(row)) !== JSON.stringify(sent);
    deps.events.update(eventId, { remoteId: g.id, etag: g.etag, syncStatus: edited ? 'local-dirty' : 'synced' });
    if (edited) queueAgain('update', null);
  }

  /**
   * An insert reached Google but its answer never reached us, so the create is
   * still queued. Links the local event to the remote one. True when the two
   * copies need nothing more.
   */
  function adopt(collectionId: string, create: SyncQueueOp, g: GEvent): boolean {
    deps.sync.dequeue(create.opId);
    const row = deps.events.get(create.eventId);
    if (!row) return false;
    if (g.status === 'cancelled') {
      // Deleted on Google since: keep ours as a local event.
      deps.events.update(row.id, { calendarId: 'default', remoteId: null, etag: null, syncStatus: null });
      return true;
    }
    const input = gEventToInput(g, collectionId);
    if (input && JSON.stringify(rowToGEvent(row)) === JSON.stringify(rowToGEvent({ ...row, ...input } as EventRow))) {
      deps.events.update(row.id, { remoteId: g.id, etag: g.etag, syncStatus: 'synced' });
      return true;
    }
    // They differ: an unsent update with no etag makes the pull see both sides changed.
    deps.events.update(row.id, { remoteId: g.id, etag: null, syncStatus: 'local-dirty' });
    deps.sync.enqueue({ opId: newId(), calendarId: collectionId, eventId: row.id, op: 'update', payload: null, createdAt: deps.now() });
    return false;
  }

  async function pull(collectionId: string): Promise<number> {
    const remoteId = remoteCalendarId(collectionId);
    const token = deps.sync.getToken(collectionId);
    let page = await deps.client.listEvents(remoteId, { syncToken: token });
    if (page.gone) {
      deps.sync.clearToken(collectionId); // 410 GONE → drop token, full resync
      page = await deps.client.listEvents(remoteId, { syncToken: null });
    }
    let changed = 0;
    for (const g of page.items) {
      const lost = deps.sync.pending(collectionId).find((o) => o.op === 'create' && idempotentId(o.opId) === g.id);
      if (lost && adopt(collectionId, lost, g)) {
        changed++;
        continue;
      }
      const queued = deps.sync.pending(collectionId);
      const unsentDelete = queued.find((o) => o.op === 'delete' && o.payload?.['remoteId'] === g.id);
      if (unsentDelete) {
        const cancelled = g.status === 'cancelled';
        if (!cancelled && g.etag === unsentDelete.payload?.['etag']) continue; // unchanged: the delete still stands
        deps.sync.dequeue(unsentDelete.opId); // already gone, or changed on Google since: their version wins
        if (cancelled) continue;
      }
      const existing = deps.events.getByRemoteId(g.id);
      const unsentUpdate = existing && queued.find((o) => o.op === 'update' && o.eventId === existing.id);
      if (existing && unsentUpdate) {
        if (g.status === 'cancelled') {
          // Deleted on Google but edited here: keep the edit as a local event.
          deps.sync.dequeue(unsentUpdate.opId);
          deps.events.update(existing.id, { calendarId: 'default', remoteId: null, etag: null, syncStatus: null });
          changed++;
          continue;
        }
        if (g.etag === existing.etag) continue; // only we changed it: push will send it
      }
      if (g.status === 'cancelled') {
        if (existing) {
          deps.events.softDelete(existing.id); // deletion tombstoned locally
          changed++;
        }
        continue;
      }
      const input = gEventToInput(g, collectionId);
      if (!input) continue;
      if (existing) {
        deps.events.update(existing.id, input);
        deps.events.replaceExdates(existing.id, input.exdates);
      } else {
        const row = deps.events.create(input);
        deps.events.replaceExdates(row.id, input.exdates);
      }
      if (existing && unsentUpdate) {
        // I7.5: both sides changed. Never silently overwrite.
        deps.sync.dequeue(unsentUpdate.opId);
        raise(collectionId, existing);
      }
      changed++;
    }
    if (page.nextSyncToken) deps.sync.setToken(collectionId, page.nextSyncToken, deps.now());
    return changed;
  }

  async function push(collectionId: string): Promise<number> {
    if (deps.directionOf(collectionId) !== 'two-way') return 0;
    const remoteId = remoteCalendarId(collectionId);
    let changed = 0;
    for (const op of deps.sync.pending(collectionId)) {
      // A pull earlier in this loop may have settled it already.
      if (!deps.sync.pending(collectionId).some((o) => o.opId === op.opId)) continue;
      try {
        if (op.op === 'create') {
          const row = deps.events.get(op.eventId);
          if (!row || row.deletedAt) { deps.sync.dequeue(op.opId); continue; }
          const sent = rowToGEvent(row);
          const { recurrence, ...rest } = sent;
          const body = recurrence?.length ? sent : rest;
          const g = await deps.client.insertEvent(remoteId, { ...body, id: idempotentId(op.opId) });
          deps.sync.dequeue(op.opId);
          settle(collectionId, op.eventId, g, sent);
        } else if (op.op === 'update') {
          const row = deps.events.get(op.eventId);
          if (!row || !row.remoteId || !row.etag) { deps.sync.dequeue(op.opId); continue; }
          const sent = rowToGEvent(row);
          const g = await deps.client.patchEvent(remoteId, row.remoteId, asPatch(sent), row.etag);
          deps.sync.dequeue(op.opId);
          settle(collectionId, op.eventId, g, sent);
        } else {
          const payload = op.payload as { remoteId?: string; etag?: string } | null;
          if (payload?.remoteId && payload.etag) await deps.client.deleteEvent(remoteId, payload.remoteId, payload.etag);
          deps.sync.dequeue(op.opId);
        }
        changed++;
      } catch (e) {
        if (e instanceof GEtagError) {
          // A refused delete gives way to the remote version, which the pull restores.
          if (op.op === 'delete') deps.sync.dequeue(op.opId);
          // A refused update stays queued, so the pull sees both sides changed and raises the conflict.
          await pull(collectionId);
        } else if (e instanceof GRejectedError) {
          // Kept for the next sync. Queued changes do not depend on each other, so go on.
          deps.log?.(`push refused for ${op.eventId}: ${e.message}`);
          deps.onRejected?.();
        } else {
          // Network/transient: leave the op queued so it flushes on reconnect.
          deps.log?.(`push deferred for ${op.eventId}: ${e instanceof Error ? e.message : String(e)}`);
          break;
        }
      }
    }
    return changed;
  }

  return {
    pull,
    push,

    /** Pull then (two-way) push a single synced calendar. */
    async runSync(collectionId: string): Promise<number> {
      const changed = await pull(collectionId);
      return changed + (await push(collectionId));
    },

    /** Pull+push every synced calendar; returns total changed. */
    async runAll(): Promise<number> {
      let changed = 0;
      for (const c of deps.syncedCalendars()) {
        changed += await pull(c);
        changed += await push(c);
      }
      return changed;
    },

    pendingConflicts(): ConflictInfo[] {
      return [...conflicts.values()].map((c) => c.info);
    },

    /** Resolve a captured conflict: keep local (re-push), keep remote (no-op), or keep both. */
    resolveConflict(eventId: string, choice: 'mine' | 'theirs' | 'both'): void {
      const entry = conflicts.get(eventId);
      if (!entry) return;
      const { snapshot } = entry;
      if (choice === 'theirs') {
        // remote already applied by the re-pull; nothing to do.
      } else if (choice === 'mine') {
        const { title, startTs, endTs, tz, allDay, rrule, location, notes, reminderMin } = snapshot;
        deps.events.update(eventId, { title, startTs, endTs, tz, allDay, rrule, location, notes, reminderMin, syncStatus: 'local-dirty' });
        deps.events.replaceExdates(eventId, snapshot.exdates);
        deps.sync.enqueue({ opId: newId(), calendarId: entry.info.calendarId, eventId, op: 'update', payload: null, createdAt: deps.now() });
      } else {
        // keep both: remote stays as the synced event; local copy becomes a new local-only event.
        deps.events.create({
          title: snapshot.title, startTs: snapshot.startTs, endTs: snapshot.endTs, tz: snapshot.tz,
          allDay: snapshot.allDay, rrule: snapshot.rrule, location: snapshot.location, notes: snapshot.notes,
          calendarId: 'default',
        });
      }
      conflicts.delete(eventId);
    },
  };
}

/**
 * PATCH merges nested objects, so switching between timed and all-day has to
 * null the form that no longer applies.
 */
function asPatch(body: Partial<GEvent>): Partial<GEvent> {
  const clear = { date: null, dateTime: null, timeZone: null } as unknown as GDateTime;
  return { ...body, start: { ...clear, ...body.start }, end: { ...clear, ...body.end } };
}

/** A Google-valid event id (base32hex, 5-1024 chars) derived from our op id, for insert idempotency. */
function idempotentId(opId: string): string {
  const hex = opId.replace(/[^0-9a-v]/gi, '').toLowerCase();
  return `apollo${hex}`.slice(0, 100);
}
