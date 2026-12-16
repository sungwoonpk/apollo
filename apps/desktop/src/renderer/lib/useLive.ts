import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { configureCalendars, configureFormat, type DataChanged, type Settings } from '@apollo/shared';

/**
 * I2: keep format.ts's process-wide context in step with the user's locale,
 * time format, and week start. Call once at each window root; every fmt* call
 * then reads the fresh context, and format-consuming components re-render on
 * settings.changed because they read the settings blob too.
 */
export function useFormatInit(): void {
  useEffect(() => {
    const apply = (s: Settings): void => {
      configureFormat({
        locale: s.locale.region ?? navigator.language,
        timeFormat: s.profile.timeFormat,
        weekStart: s.profile.weekStart,
      });
      configureCalendars(s.calendars.active);
    };
    void window.apollo.call('settings.get', {}).then(apply);
    return window.apollo.on('settings.changed', apply);
  }, []);
}

/**
 * E2/E7 renderer live-sync helpers. useSettings tracks the live settings blob
 * (re-renders on settings.changed); useDataSync re-runs a loader whenever a
 * matching entity changes anywhere (voice, chat, or another Workspace pane).
 */
// The last settings this window saw. A view opened again starts from them instead of from
// nothing, so it draws at once; the read below still brings the newest.
let lastSettings: Settings | null = null;

export function useSettings(): Settings | null {
  const [settings, setSettings] = useState<Settings | null>(lastSettings);
  useEffect(() => {
    let alive = true;
    void window.apollo.call('settings.get', {}).then((s) => {
      lastSettings = s;
      if (alive) setSettings(s);
    });
    const off = window.apollo.on('settings.changed', (s) => {
      lastSettings = s;
      setSettings(s);
    });
    return () => {
      alive = false;
      off();
    };
  }, []);
  return settings;
}

/**
 * One read at a time: asks that arrive while a read is out (a calendar refresh can
 * announce hundreds of changes at once) fold into a single read after it, instead of
 * one read each. That also keeps an older answer from landing after a newer one.
 * A failed read keeps what is shown and is reported to `failed`; the next ask reads again.
 */
export function foldReads<T>(
  read: () => Promise<T>,
  apply: (data: T) => void,
  failed: (e: unknown) => void = () => undefined,
): { run: () => void; stop: () => void } {
  let alive = true;
  let reading = false;
  let again = false;
  const run = (): void => {
    if (!alive) return;
    if (reading) {
      again = true;
      return;
    }
    reading = true;
    // Through a promise, so a loader that throws before it returns one still counts as a failed read.
    void Promise.resolve()
      .then(read)
      .then(
        (d) => {
          if (alive) apply(d);
        },
        (e: unknown) => {
          console.warn('a live view could not read its data', e);
          if (alive) failed(e);
        },
      )
      .finally(() => {
        reading = false;
        if (again) {
          again = false;
          run();
        }
      });
  };
  return { run, stop: () => { alive = false; } };
}

/**
 * What each cached view last read, by its cache key and deps. Shown at once when the view is
 * opened again (or goes back to a week it showed before) while a fresh read runs, so moving
 * between pages never starts from an empty page. Bounded: the oldest entries go first.
 */
const lastReads = new Map<string, unknown>();
const LAST_READS_MAX = 80;
export function rememberRead(key: string, data: unknown): void {
  forgetOnAccountChange();
  lastReads.delete(key);
  lastReads.set(key, data);
  if (lastReads.size > LAST_READS_MAX) {
    const oldest = lastReads.keys().next().value;
    if (oldest !== undefined) lastReads.delete(oldest);
  }
}
/** The last read kept for `key`, or null. */
export function lastRead<T>(key: string | null): T | null {
  return key !== null && lastReads.has(key) ? (lastReads.get(key) as T) : null;
}
// Another person's data must never stand in, so signing out or into another account
// forgets every last read (and the last settings).
let watchingAccount = false;
// null until the first word from main, so the first sign-in or sign-out always counts as a change.
let lastAccount: string | undefined | null = null;
function forgetOnAccountChange(): void {
  if (watchingAccount || typeof window === 'undefined' || !window.apollo) return;
  watchingAccount = true;
  window.apollo.on('auth.state', (a) => {
    const who = a.status === 'signedIn' ? a.user?.email : undefined;
    if (a.status === 'signingIn' || who === lastAccount) return;
    lastAccount = who;
    lastReads.clear();
    lastSettings = null;
  });
}

/**
 * Runs `load` on mount, whenever a data.changed for one of `entities` arrives,
 * and whenever a value in `deps` changes (the week or month being shown, a
 * search text). `load` is read through the latest render each time, so a change
 * that arrives after the person moved to another week loads that week, not the
 * one that was showing when the hook started.
 *
 * With a `cacheKey`, the last read for the same key and deps is shown until the
 * new read lands (stale while it refreshes).
 */
export function useDataSync<T>(
  entities: ReadonlyArray<DataChanged['entity']>,
  load: () => Promise<T>,
  deps: ReadonlyArray<string | number | boolean | null | undefined> = [],
  cacheKey?: string,
): { data: T | null; reload: () => void; failed: boolean } {
  const depsKey0 = deps.map(String).join('|');
  const slot = cacheKey === undefined ? null : `${cacheKey}|${depsKey0}`;
  // The data and the slot it was read for; when the deps move on, the new slot's last read
  // (or else what was showing) stands in until the new read lands.
  const [held, setHeld] = useState<{ slot: string | null; data: T | null }>(() => ({ slot, data: lastRead<T>(slot) }));
  const data = held.slot === slot ? held.data : (lastRead<T>(slot) ?? held.data);
  // The last read failed, so a view with nothing yet can say so instead of waiting forever.
  const [failed, setFailed] = useState(false);
  const key = entities.join(',');
  const depsKey = depsKey0;
  const loadRef = useRef(load);
  // Kept current after every render, before the effects below read it.
  useLayoutEffect(() => {
    loadRef.current = load;
  });
  // A monotonically increasing tick forces reloads; the effect owns all reads.
  const [tick, setTick] = useState(0);

  useEffect(() => {
    forgetOnAccountChange();
    const reads = foldReads(
      () => loadRef.current(),
      (d) => {
        if (slot !== null) rememberRead(slot, d);
        setHeld({ slot, data: d });
        setFailed(false);
      },
      () => setFailed(true),
    );
    const run = reads.run;
    run();
    const wanted = new Set(entities);
    const off = window.apollo.on('data.changed', (c) => {
      if (wanted.has(c.entity)) run();
    });
    return () => {
      reads.stop();
      off();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tick, depsKey]);

  // Stable identity so callers can safely list `reload` in effect deps without
  // creating a render loop (setTick from useState is itself stable).
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, reload, failed };
}

/** Subscribes to main → workspace navigation (deep links, app.open tool). */
export function useNavigate(onNavigate: (view: 'chat' | 'today' | 'calendar' | 'notes', dateIso?: string, noteId?: string, convId?: string) => void): void {
  useEffect(() => {
    const off = window.apollo.on('workspace.navigate', (n) => onNavigate(n.view, n.dateIso, n.noteId, n.convId));
    return off;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
