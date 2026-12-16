import { type Db } from '../connection';
import { type DataChanged } from '@apollo/shared';
import { createDataBus, wrapMutations, type DataBus } from '../bus';
import { createEventsRepo } from './events';
import { createRemindersRepo } from './reminders';
import { createTimersRepo } from './timers';
import { createAlarmsRepo } from './alarms';
import { createNotesRepo } from './notes';
import { createTodosRepo } from './todos';
import { createContactsRepo } from './contacts';
import { createConversationsRepo } from './conversations';
import { createMemoryRepo } from './memory';
import { createUndoRepo } from './undo';
import { createSyncRepo } from './sync';
import { createCapabilityMissesRepo, createFeedsRepo, createPerfRepo, createSettingsRepo, createOAuthRepo } from './misc';
import { createSuggestionsRepo } from './suggestions';
import { createChunksRepo } from './chunks';
import { createActionLogRepo } from './actionLog';
import { createUsageLogRepo } from './usageLog';

/** All mutating repo methods publish onto the DataBus (E2). */
export function createRepos(db: Db, bus: DataBus = createDataBus()) {
  // Inside a transaction the change events wait for the commit, so no window or rule
  // hears about a row that a rollback then takes away.
  let held: DataChanged[] | null = null;
  const repoBus: DataBus = {
    publish: (change) => (held ? void held.push(change) : bus.publish(change)),
    subscribe: (fn) => bus.subscribe(fn),
  };
  return {
    bus,
    /** Runs `fn` as one database transaction: if it throws, none of its writes stay and no change is announced. */
    transact<T>(fn: () => T): T {
      if (held) return db.transaction(fn)(); // nested: the outer one announces
      held = [];
      let done: DataChanged[] = [];
      try {
        const result = db.transaction(fn)();
        done = held;
        return result;
      } finally {
        held = null;
        for (const change of done) bus.publish(change);
      }
    },
    events: wrapMutations(
      createEventsRepo(db),
      'event',
      {
        create: { op: 'create', id: 'ret.id' },
        update: { op: 'update', id: 'arg0' },
        softDelete: { op: 'delete', id: 'arg0' },
        restore: { op: 'update', id: 'arg0' },
        addExdate: { op: 'update', id: 'arg0' },
        removeExdate: { op: 'update', id: 'arg0' },
      },
      repoBus,
    ),
    reminders: wrapMutations(
      createRemindersRepo(db),
      'reminder',
      {
        create: { op: 'create', id: 'ret.id' },
        complete: { op: 'update', id: 'arg0' },
        uncomplete: { op: 'update', id: 'arg0' },
        snooze: { op: 'update', id: 'arg0' },
        markFired: { op: 'update', id: 'arg0' },
        rearm: { op: 'update', id: 'arg0' },
        softDelete: { op: 'delete', id: 'arg0' },
        restore: { op: 'update', id: 'arg0' },
      },
      repoBus,
    ),
    timers: wrapMutations(
      createTimersRepo(db),
      'timer',
      {
        start: { op: 'create', id: 'ret.id' },
        cancel: { op: 'delete', id: 'arg0' },
        uncancel: { op: 'create', id: 'arg0' },
        markFired: { op: 'update', id: 'arg0' },
      },
      repoBus,
    ),
    alarms: createAlarmsRepo(db),
    notes: wrapMutations(
      createNotesRepo(db),
      'note',
      {
        save: { op: 'create', id: 'ret.id' },
        update: { op: 'update', id: 'arg0' },
        saveDoc: { op: 'update', id: 'arg0' },
        setPinned: { op: 'update', id: 'arg0' },
        setTags: { op: 'update', id: 'arg0' },
        softDelete: { op: 'delete', id: 'arg0' },
        restore: { op: 'update', id: 'arg0' },
        purge: { op: 'delete', id: 'arg0' },
      },
      repoBus,
    ),
    todos: wrapMutations(
      createTodosRepo(db),
      'todo',
      {
        add: { op: 'create', id: 'ret.id' },
        complete: { op: 'update', id: 'arg0' },
        uncomplete: { op: 'update', id: 'arg0' },
        softDelete: { op: 'delete', id: 'arg0' },
        restore: { op: 'update', id: 'arg0' },
      },
      repoBus,
    ),
    contacts: createContactsRepo(db),
    conversations: createConversationsRepo(db),
    memory: createMemoryRepo(db),
    undo: createUndoRepo(db),
    capabilityMisses: createCapabilityMissesRepo(db),
    feeds: createFeedsRepo(db),
    perf: createPerfRepo(db),
    settings: createSettingsRepo(db),
    oauth: createOAuthRepo(db),
    suggestions: createSuggestionsRepo(db, { tz: () => Intl.DateTimeFormat().resolvedOptions().timeZone }),
    chunks: createChunksRepo(db),
    actionLog: createActionLogRepo(db),
    usageLog: createUsageLogRepo(db),
    sync: createSyncRepo(db),
  };
}

export type Repos = ReturnType<typeof createRepos>;

export * from './events';
export * from './reminders';
export * from './timers';
export * from './alarms';
export * from './notes';
export * from './todos';
export * from './contacts';
export * from './conversations';
export * from './memory';
export * from './undo';
export * from './misc';
export * from './suggestions';
export * from './chunks';
export * from './actionLog';
export * from './usageLog';
