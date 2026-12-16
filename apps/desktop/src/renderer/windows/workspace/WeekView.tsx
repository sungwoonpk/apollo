import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DateTime } from 'luxon';
import { calendarColor, fmtDate, fmtHour, fmtRange, fmtTime, STRINGS, type OccurrenceDTO } from '@apollo/shared';
import { useDataSync } from '../../lib/useLive';
import { ipcErrorText } from '../../lib/ipcError';
import { layoutOverlaps, snap15 } from '../../lib/calendarLayout';
import { EventEditorModal, type EditorInitial } from './EventEditorModal';
import { ScopeDialog } from './ScopeDialog';

const HOUR_PX = 44;               // vertical pixels per hour
const INITIAL_SCROLL_HOUR = 6;    // E3.2

export function WeekView({ anchor, localTz }: { anchor: DateTime; localTz: string }): React.JSX.Element {
  const weekStartDt = useMemo(() => anchor.startOf('week'), [anchor]); // luxon week starts Monday
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => weekStartDt.plus({ days: i })), [weekStartDt]);
  const rangeStart = weekStartDt.startOf('day').toMillis();
  const rangeEnd = weekStartDt.plus({ days: 7 }).startOf('day').toMillis();

  const { data: occ, reload } = useDataSync<OccurrenceDTO[]>(['event'], () =>
    window.apollo.call('events.list', { startMs: rangeStart, endMs: rangeEnd }),
    [rangeStart, rangeEnd],
    'events.list',
  );

  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = INITIAL_SCROLL_HOUR * HOUR_PX;
  }, []);

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  const [editor, setEditor] = useState<{ initial: EditorInitial } | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const refused = (err: unknown): void => setSaveError(ipcErrorText(err, STRINGS.workspace.editor.saveFailed));
  const closeEditor = (): void => {
    setEditor(null);
    setSaveError(null);
  };
  const [scopePrompt, setScopePrompt] = useState<{ o: OccurrenceDTO; startTs: number; endTs: number } | null>(null);

  const allDayByDay = useMemo(() => bucketAllDay(occ ?? [], days), [occ, days]);
  const timedByDay = useMemo(() => bucketTimed(occ ?? [], days), [occ, days]);

  /** Persist a moved/resized occurrence; recurring ones ask scope first. */
  const persistMove = (o: OccurrenceDTO, startTs: number, endTs: number): void => {
    if (o.isRecurring) {
      setScopePrompt({ o, startTs, endTs });
      return;
    }
    void window.apollo
      .call('events.update', {
        id: o.eventId,
        patch: {
          startIso: DateTime.fromMillis(startTs, { zone: o.tz }).toISO({ includeOffset: false }) ?? '',
          endIso: DateTime.fromMillis(endTs, { zone: o.tz }).toISO({ includeOffset: false }) ?? '',
        },
        scope: 'all',
      })
      .then(reload)
      .catch(reload); // refused (read-only): redraw at the old time
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* all-day row pinned to top */}
      <div style={{ display: 'grid', gridTemplateColumns: `48px repeat(7, 1fr)`, borderBottom: '1px solid var(--border)' }}>
        <div style={{ padding: 'var(--sp-1)', fontSize: 'var(--fs-caption)', color: 'var(--text-3)' }}>{STRINGS.workspace.calendar.allDay}</div>
        {days.map((d, i) => (
          <div key={d.toISODate()} style={{ borderLeft: '0.5px solid var(--border)', padding: 2, minHeight: 24 }}>
            <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-3)', textAlign: 'center' }}>{fmtDate(d.toMillis(), 'weekday-day')}</div>
            {(allDayByDay[i] ?? []).map((o) => (
              <div key={`${o.eventId}-${o.occStartTs}`} style={{ ...allDayChip, borderLeft: `3px solid ${calendarColor(o.calendarId)}` }} onClick={() => openEditor(o, setEditor)} title={o.title}>{o.title}</div>
            ))}
          </div>
        ))}
      </div>

      <div ref={scrollRef} data-week-scroll style={{ flex: 1, overflowY: 'auto', position: 'relative' }}>
        <div style={{ display: 'grid', gridTemplateColumns: `48px repeat(7, 1fr)`, height: 24 * HOUR_PX, position: 'relative' }}>
          {/* hour gutter */}
          <div style={{ position: 'relative' }}>
            {Array.from({ length: 24 }, (_, h) => (
              <div key={h} style={{ position: 'absolute', top: h * HOUR_PX - 6, right: 4, fontSize: 'var(--fs-caption)', color: 'var(--text-3)' }}>{fmtHour(h)}</div>
            ))}
          </div>

          {days.map((d, i) => (
            <DayColumn
              key={d.toISODate()}
              day={d}
              dayIndex={i}
              dayCount={days.length}
              events={timedByDay[i] ?? []}
              nowMs={nowMs}
              onCreate={(startTs, endTs) => {
                void window.apollo
                  .call('events.create', {
                    title: STRINGS.workspace.calendar.newEvent,
                    startIso: DateTime.fromMillis(startTs, { zone: localTz }).toISO({ includeOffset: false }) ?? '',
                    endIso: DateTime.fromMillis(endTs, { zone: localTz }).toISO({ includeOffset: false }) ?? '',
                    tz: localTz,
                  })
                  .then(reload)
                  .catch(reload);
              }}
              onMove={persistMove}
              onOpen={(o) => openEditor(o, setEditor)}
            />
          ))}
        </div>
      </div>

      {editor ? (
        <EventEditorModal
          initial={editor.initial}
          onClose={closeEditor}
          saveError={saveError}
          onSave={(r) => {
            const doSave = (scope: 'single' | 'all' | null): void => {
              void window.apollo
                .call('events.update', {
                  id: r.id as string,
                  patch: { title: r.title, startIso: r.startIso, endIso: r.endIso, tz: r.tz, allDay: r.allDay, rrule: r.rrule, location: r.location || null, notes: r.notes || null, reminderMin: r.reminderMin, calendarId: r.calendarId },
                  scope: scope ?? 'all',
                  ...(editor.initial.occStartTs !== undefined ? { occStartTs: editor.initial.occStartTs } : {}),
                })
                .then(() => { closeEditor(); reload(); })
                .catch(refused);
            };
            doSave(editor.initial.isRecurring ? 'single' : null);
          }}
          onDelete={() => {
            void window.apollo
              .call('events.delete', { id: editor.initial.id as string, scope: editor.initial.isRecurring ? 'single' : 'all', ...(editor.initial.occStartTs !== undefined ? { occStartTs: editor.initial.occStartTs } : {}) })
              .then(() => { closeEditor(); reload(); })
              .catch(refused);
          }}
        />
      ) : null}

      {scopePrompt ? (
        <ScopeDialog
          onCancel={() => { setScopePrompt(null); reload(); }}
          onChoose={(scope) => {
            const { o, startTs, endTs } = scopePrompt;
            void window.apollo
              .call('events.update', {
                id: o.eventId,
                patch: {
                  startIso: DateTime.fromMillis(startTs, { zone: o.tz }).toISO({ includeOffset: false }) ?? '',
                  endIso: DateTime.fromMillis(endTs, { zone: o.tz }).toISO({ includeOffset: false }) ?? '',
                },
                scope,
                occStartTs: o.occStartTs,
              })
              .then(() => { setScopePrompt(null); reload(); })
              .catch(() => { setScopePrompt(null); reload(); });
          }}
        />
      ) : null}
    </div>
  );
}

function DayColumn({
  day,
  dayIndex,
  dayCount,
  events,
  nowMs,
  onCreate,
  onMove,
  onOpen,
}: {
  day: DateTime;
  dayIndex: number;
  dayCount: number;
  events: OccurrenceDTO[];
  nowMs: number;
  onCreate: (startTs: number, endTs: number) => void;
  onMove: (o: OccurrenceDTO, startTs: number, endTs: number) => void;
  onOpen: (o: OccurrenceDTO) => void;
}): React.JSX.Element {
  const colRef = useRef<HTMLDivElement>(null);
  const dayStart = day.startOf('day');
  const [dragCreate, setDragCreate] = useState<{ y0: number; y1: number } | null>(null);

  const laid = useMemo(
    () => layoutOverlaps(events.map((o) => ({ id: `${o.eventId}-${o.occStartTs}`, startMs: o.occStartTs, endMs: o.occEndTs }))),
    [events],
  );
  const byId = useMemo(() => new Map(events.map((o) => [`${o.eventId}-${o.occStartTs}`, o])), [events]);

  const yToMs = (y: number): number => snap15(dayStart.toMillis() + (y / HOUR_PX) * 3_600_000);

  // The pointer's last place, so drawing a new event can follow the page when it scrolls under a still pointer.
  const lastY = useRef(0);
  const stopFollow = useRef<(() => void) | null>(null);
  useEffect(() => () => stopFollow.current?.(), []);
  const yNow = (): number => lastY.current - colRef.current!.getBoundingClientRect().top;

  const onPointerDown = (e: React.PointerEvent): void => {
    if (e.target !== colRef.current) return; // only empty space
    const y0 = e.clientY - colRef.current!.getBoundingClientRect().top;
    lastY.current = e.clientY;
    setDragCreate({ y0, y1: y0 });
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const scroller = colRef.current!.closest<HTMLElement>('[data-week-scroll]');
    const follow = (): void => setDragCreate((d) => (d ? { y0: d.y0, y1: yNow() } : d));
    scroller?.addEventListener('scroll', follow, { passive: true });
    stopFollow.current = () => {
      scroller?.removeEventListener('scroll', follow);
      stopFollow.current = null;
    };
  };
  const onPointerMove = (e: React.PointerEvent): void => {
    if (!dragCreate) return;
    lastY.current = e.clientY;
    setDragCreate({ y0: dragCreate.y0, y1: yNow() });
  };
  const finish = (): void => {
    stopFollow.current?.();
    setDragCreate(null);
  };
  const onPointerUp = (): void => {
    if (!dragCreate) return;
    const a = Math.min(dragCreate.y0, dragCreate.y1);
    const b = Math.max(dragCreate.y0, dragCreate.y1);
    const startTs = yToMs(a);
    const endTs = Math.max(startTs + 15 * 60_000, yToMs(b));
    finish();
    onCreate(startTs, endTs);
  };

  const isToday = day.hasSame(DateTime.fromMillis(nowMs), 'day');
  const nowY = ((nowMs - dayStart.toMillis()) / 3_600_000) * HOUR_PX;

  return (
    <div
      ref={colRef}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={finish}
      data-day-col
      style={{ position: 'relative', borderLeft: '0.5px solid var(--border)', cursor: 'crosshair', touchAction: 'none' }}
    >
      {Array.from({ length: 24 }, (_, h) => (
        <div key={h} style={{ position: 'absolute', top: h * HOUR_PX, left: 0, right: 0, borderTop: '0.5px solid var(--border)', opacity: 0.5 }} />
      ))}

      {laid.map((l) => {
        const o = byId.get(l.id)!;
        const top = ((o.occStartTs - dayStart.toMillis()) / 3_600_000) * HOUR_PX;
        const height = Math.max(14, ((o.occEndTs - o.occStartTs) / 3_600_000) * HOUR_PX);
        const width = `calc(${100 / l.lanes}% - 2px)`;
        const left = `calc(${(100 / l.lanes) * l.lane}% + 1px)`;
        return (
          <TimedChip
            key={l.id}
            o={o}
            top={top}
            height={height}
            left={left}
            width={width}
            hourPx={HOUR_PX}
            dayIndex={dayIndex}
            dayCount={dayCount}
            onOpen={() => onOpen(o)}
            onMove={onMove}
            dayStartMs={dayStart.toMillis()}
          />
        );
      })}

      {dragCreate ? <CreateGhost dragCreate={dragCreate} dayStartMs={dayStart.toMillis()} yToMs={yToMs} /> : null}

      {isToday ? <div style={{ position: 'absolute', top: nowY, left: 0, right: 0, height: 2, background: 'var(--danger)', pointerEvents: 'none', zIndex: 5 }} /> : null}
    </div>
  );
}

/** While drawing a new event: the snapped slot, gliding from one quarter hour to the next, with its times. */
function CreateGhost({
  dragCreate,
  dayStartMs,
  yToMs,
}: {
  dragCreate: { y0: number; y1: number };
  dayStartMs: number;
  yToMs: (y: number) => number;
}): React.JSX.Element {
  const startTs = yToMs(Math.min(dragCreate.y0, dragCreate.y1));
  const endTs = Math.max(startTs + QUARTER_MS, yToMs(Math.max(dragCreate.y0, dragCreate.y1)));
  return (
    <div
      style={{
        position: 'absolute',
        top: msToPx(startTs - dayStartMs, HOUR_PX),
        height: msToPx(endTs - startTs, HOUR_PX),
        left: 1,
        right: 1,
        background: 'var(--accent-soft)',
        border: '1px solid var(--accent)',
        borderRadius: 6,
        padding: '1px 4px',
        fontSize: 'var(--fs-caption)',
        color: 'var(--text-1)',
        overflow: 'hidden',
        pointerEvents: 'none',
        transition: GLIDE,
        zIndex: 4,
      }}
    >
      {fmtRange(startTs, endTs)}
    </div>
  );
}

const QUARTER_MS = 15 * 60_000;
const DAY_MS = 24 * 3_600_000;
/** Snapped steps glide instead of jumping: short enough to feel direct, long enough to look smooth. */
const GLIDE = 'top 90ms ease-out, height 90ms ease-out, transform 140ms ease-out, box-shadow 140ms ease-out';
const msToPx = (ms: number, hourPx: number): number => (ms / 3_600_000) * hourPx;
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

type ChipMode = 'move' | 'top' | 'bottom';
type ChipSpot = { start: number; end: number; shift: number; colW: number };

/** Where a drag puts the event: times snap to quarter hours, a move can also slide to another day of the week. */
export function dragSpot(
  mode: ChipMode,
  orig: { start: number; end: number },
  dyMs: number,
  dayShift: number,
  dayStartMs: number,
): { start: number; end: number; shift: number } {
  const dayEnd = dayStartMs + DAY_MS;
  if (mode === 'move') {
    const dur = orig.end - orig.start;
    const start = clamp(snap15(orig.start + dyMs), dayStartMs, Math.max(dayStartMs, dayEnd - dur));
    return { start, end: start + dur, shift: dayShift };
  }
  if (mode === 'top') {
    const start = clamp(snap15(orig.start + dyMs), dayStartMs, orig.end - QUARTER_MS);
    return { start, end: orig.end, shift: 0 };
  }
  const end = clamp(snap15(orig.end + dyMs), orig.start + QUARTER_MS, dayEnd);
  return { start: orig.start, end, shift: 0 };
}

function TimedChip({
  o,
  top,
  height,
  left,
  width,
  hourPx,
  dayStartMs,
  dayIndex,
  dayCount,
  onOpen,
  onMove,
}: {
  o: OccurrenceDTO;
  top: number;
  height: number;
  left: string;
  width: string;
  hourPx: number;
  dayStartMs: number;
  dayIndex: number;
  dayCount: number;
  onOpen: () => void;
  onMove: (o: OccurrenceDTO, startTs: number, endTs: number) => void;
}): React.JSX.Element {
  // What a held drag needs: where the pointer started and is now, and how far the page had scrolled,
  // so the block follows the pointer even when the page scrolls under it.
  type Hold = { mode: ChipMode; x: number; y: number; px: number; py: number; colW: number; moved: boolean; scroller: HTMLElement | null; scroll0: number };
  const drag = useRef<Hold | null>(null);
  // Where the chip is while it is held, and, after letting go, until the saved time comes back.
  const [live, setLive] = useState<ChipSpot | null>(null);
  const [held, setHeld] = useState<(ChipSpot & { base: string }) | null>(null);
  const heldTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopHold = useRef<(() => void) | null>(null);
  useEffect(() => () => {
    if (heldTimer.current) clearTimeout(heldTimer.current);
    stopHold.current?.();
  }, []);

  const base = `${o.occStartTs}-${o.occEndTs}`;
  const spot: ChipSpot | null = live ?? (held && held.base === base ? held : null);

  /** The spot under the pointer right now, counting any scrolling since the press. */
  const spotNow = (): ChipSpot => {
    const d = drag.current!;
    const scrolled = d.scroller ? d.scroller.scrollTop - d.scroll0 : 0;
    const shift = d.mode === 'move' && d.colW > 0 ? clamp(Math.round((d.px - d.x) / d.colW), -dayIndex, dayCount - 1 - dayIndex) : 0;
    const next = dragSpot(d.mode, { start: o.occStartTs, end: o.occEndTs }, ((d.py - d.y + scrolled) / hourPx) * 3_600_000, shift, dayStartMs);
    return { ...next, colW: d.colW };
  };

  const begin = (mode: ChipMode, e: React.PointerEvent): void => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const col = (e.currentTarget as HTMLElement).closest('[data-day-col]');
    const scroller = (e.currentTarget as HTMLElement).closest<HTMLElement>('[data-week-scroll]');
    drag.current = { mode, x: e.clientX, y: e.clientY, px: e.clientX, py: e.clientY, colW: col ? col.getBoundingClientRect().width : 0, moved: false, scroller, scroll0: scroller?.scrollTop ?? 0 };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);

    // Scrolling while holding (wheel, trackpad) moves the page under a still pointer: follow it.
    const onScroll = (): void => {
      if (drag.current?.moved) setLive(spotNow());
    };
    // Near the top or bottom edge the page scrolls by itself, faster the closer to the edge.
    let raf = 0;
    const EDGE = 56;
    const tick = (): void => {
      const d = drag.current;
      if (!d?.scroller) return;
      const r = d.scroller.getBoundingClientRect();
      const speed = d.py < r.top + EDGE ? -(r.top + EDGE - d.py) / 4 : d.py > r.bottom - EDGE ? (d.py - (r.bottom - EDGE)) / 4 : 0;
      if (d.moved && speed !== 0) d.scroller.scrollTop += clamp(speed, -18, 18);
      raf = requestAnimationFrame(tick);
    };
    scroller?.addEventListener('scroll', onScroll, { passive: true });
    raf = requestAnimationFrame(tick);
    stopHold.current = () => {
      scroller?.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(raf);
      stopHold.current = null;
    };
  };
  const move = (e: React.PointerEvent): void => {
    const d = drag.current;
    if (!d) return;
    e.stopPropagation();
    d.px = e.clientX;
    d.py = e.clientY;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return;
    d.moved = true;
    setLive(spotNow());
  };
  const end = (e: React.PointerEvent): void => {
    const d = drag.current;
    if (!d) return;
    e.stopPropagation();
    d.px = e.clientX;
    d.py = e.clientY;
    const next = d.moved ? spotNow() : null;
    const wasClick = !d.moved;
    drag.current = null;
    stopHold.current?.();
    setLive(null);
    if (wasClick || !next) {
      onOpen();
      return;
    }
    const changed = next.start !== o.occStartTs || next.end !== o.occEndTs || next.shift !== 0;
    if (!changed) return;
    // Stay where it was dropped while the new time is saved, instead of jumping back first.
    setHeld({ ...next, base });
    if (heldTimer.current) clearTimeout(heldTimer.current);
    heldTimer.current = setTimeout(() => setHeld(null), 1500);
    const days = (ms: number): number => DateTime.fromMillis(ms, { zone: o.tz }).plus({ days: next.shift }).toMillis();
    onMove(o, days(next.start), days(next.end));
  };
  const cancel = (): void => {
    drag.current = null;
    stopHold.current?.();
    setLive(null);
  };

  const lifted = live !== null;
  const shownStart = spot?.start ?? o.occStartTs;
  const shownEnd = spot?.end ?? o.occEndTs;
  const edge = (mode: 'top' | 'bottom'): React.JSX.Element => (
    <div
      onPointerDown={(e) => begin(mode, e)}
      style={{ position: 'absolute', [mode]: 0, left: 0, right: 0, height: 6, cursor: 'ns-resize' }}
    />
  );

  return (
    <div
      onPointerDown={(e) => begin('move', e)}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={cancel}
      style={{
        position: 'absolute',
        top: spot ? msToPx(spot.start - dayStartMs, hourPx) : top,
        height: spot ? Math.max(14, msToPx(spot.end - spot.start, hourPx)) : height,
        left,
        width,
        transform: spot && spot.shift !== 0 ? `translateX(${spot.shift * spot.colW}px)` : 'none',
        transition: GLIDE,
        background: lifted ? 'color-mix(in srgb, var(--accent) 18%, var(--surface))' : 'var(--accent-soft)',
        boxShadow: lifted ? 'var(--shadow-card)' : 'none',
        borderLeft: `3px solid ${calendarColor(o.calendarId)}`,
        borderRadius: 6,
        padding: '1px 4px',
        fontSize: 'var(--fs-caption)',
        overflow: 'hidden',
        cursor: lifted ? 'grabbing' : 'grab',
        touchAction: 'none',
        userSelect: 'none',
        zIndex: lifted ? 10 : 2,
      }}
      title={o.title}
    >
      <div style={{ fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{o.title}</div>
      <div style={{ color: 'var(--text-2)', whiteSpace: 'nowrap' }}>{lifted ? fmtRange(shownStart, shownEnd, { tz: o.tz }) : fmtTime(o.occStartTs, { tz: o.tz })}</div>
      {edge('top')}
      {edge('bottom')}
    </div>
  );
}

function openEditor(o: OccurrenceDTO, setEditor: (s: { initial: EditorInitial }) => void): void {
  void window.apollo.call('events.get', { id: o.eventId }).then((full) => {
    setEditor({
      initial: {
        id: full.id,
        title: full.title,
        startIso: DateTime.fromMillis(o.occStartTs, { zone: o.tz }).toISO({ includeOffset: false }) ?? '',
        endIso: DateTime.fromMillis(o.occEndTs, { zone: o.tz }).toISO({ includeOffset: false }) ?? '',
        allDay: full.allDay,
        tz: full.tz,
        rrule: full.rrule,
        location: full.location ?? '',
        notes: full.notes ?? '',
        reminderMin: null,
        isRecurring: o.isRecurring,
        occStartTs: o.occStartTs,
        calendarId: full.calendarId,
      },
    });
  });
}

function bucketAllDay(occ: OccurrenceDTO[], days: DateTime[]): OccurrenceDTO[][] {
  return days.map((d) => occ.filter((o) => o.allDay && DateTime.fromMillis(o.occStartTs, { zone: o.tz }).hasSame(d, 'day')));
}
function bucketTimed(occ: OccurrenceDTO[], days: DateTime[]): OccurrenceDTO[][] {
  return days.map((d) => occ.filter((o) => !o.allDay && DateTime.fromMillis(o.occStartTs, { zone: o.tz }).hasSame(d, 'day')));
}

const allDayChip: React.CSSProperties = {
  fontSize: 'var(--fs-caption)', background: 'var(--accent-soft)', borderRadius: 6, padding: '0 4px', marginBottom: 2,
  whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', cursor: 'pointer',
};
