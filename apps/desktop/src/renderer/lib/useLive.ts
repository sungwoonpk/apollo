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
export function useSettings(): Settings | null {
  const [settings, setSettings] = useState<Settings | null>(null);
  useEffect(() => {
    let alive = true;
    void window.apollo.call('settings.get', {}).then((s) => {
      if (alive) setSettings(s);
    });
    const off = window.apollo.on('settings.changed', (s) => setSettings(s));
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
 * Runs `load` on mount, whenever a data.changed for one of `entities` arrives,
 * and whenever a value in `deps` changes (the week or month being shown, a
 * search text). `load` is read through the latest render each time, so a change
 * that arrives after the person moved to another week loads that week, not the
 * one that was showing when the hook started.
 */
export function useDataSync<T>(
  entities: ReadonlyArray<DataChanged['entity']>,
  load: () => Promise<T>,
  deps: ReadonlyArray<string | number | boolean | null | undefined> = [],
): { data: T | null; reload: () => void; failed: boolean } {
  const [data, setData] = useState<T | null>(null);
  // The last read failed, so a view with nothing yet can say so instead of waiting forever.
  const [failed, setFailed] = useState(false);
  const key = entities.join(',');
  const depsKey = deps.map(String).join('|');
  const loadRef = useRef(load);
  // Kept current after every render, before the effects below read it.
  useLayoutEffect(() => {
    loadRef.current = load;
  });
  // A monotonically increasing tick forces reloads; the effect owns all reads.
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const reads = foldReads(
      () => loadRef.current(),
      (d) => {
        setData(() => d);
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
