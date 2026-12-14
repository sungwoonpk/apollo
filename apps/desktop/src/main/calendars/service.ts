import { CALENDAR_PALETTE, type CalendarCollection, type InvokeReq } from '@apollo/shared';

/**
 * I1 local calendar collections CRUD as a pure reducer over the settings-held
 * state, so it is unit-testable without settings/db. delete blocks when events
 * exist unless reassignTo is given; the last calendar and 'default' cannot be
 * removed. The handler wires eventCount/reassign/newId to the real repos.
 */
export interface CalendarsState {
  active: CalendarCollection[];
  defaultCalendarId: string;
}

export type CrudReq = InvokeReq<'calendars.crud'>;
/**
 * A stable code, never prose. The renderer maps it to copy in STRINGS, these
 * strings used to be rendered verbatim, so users saw developer English like
 * "cannot delete the last calendar" while the written copy sat unused (C16).
 */
export type CrudError = 'notFound' | 'cannotDeleteDefault' | 'cannotDeleteLast' | 'hasEvents' | 'invalidReassign';

export interface CrudResult {
  ok: boolean;
  /** The id of the calendar a `create` made. */
  id?: string;
  error?: CrudError;
  eventCount?: number;
}

export interface CrudCtx {
  eventCount: (calendarId: string) => number;
  reassign: (from: string, to: string) => void;
  newId: () => string;
}

const DEFAULT_ID = 'default';

/** The first palette color no calendar uses yet; once all are taken, the palette repeats. */
export function nextColor(active: CalendarCollection[]): string {
  const used = new Set(active.map((c) => c.color.toLowerCase()));
  return CALENDAR_PALETTE.find((c) => !used.has(c.toLowerCase())) ?? CALENDAR_PALETTE[active.length % CALENDAR_PALETTE.length]!;
}

export function applyCalendarCrud(
  state: CalendarsState,
  req: CrudReq,
  ctx: CrudCtx,
): { state: CalendarsState; result: CrudResult } {
  const active = [...state.active];
  const find = (id: string): CalendarCollection | undefined => active.find((c) => c.id === id);

  switch (req.op) {
    case 'create': {
      const cal: CalendarCollection = { id: ctx.newId(), name: req.name.trim(), color: req.color ?? nextColor(active), kind: 'local', readOnly: false };
      return { state: { ...state, active: [...active, cal] }, result: { ok: true, id: cal.id } };
    }
    case 'recolor': {
      if (!find(req.id)) return { state, result: { ok: false, error: 'notFound' } };
      const next = active.map((c) => (c.id === req.id ? { ...c, color: req.color } : c));
      return { state: { ...state, active: next }, result: { ok: true } };
    }
    case 'rename': {
      const cal = find(req.id);
      if (!cal) return { state, result: { ok: false, error: 'notFound' } };
      const next = active.map((c) => (c.id === req.id ? { ...c, name: req.name.trim() } : c));
      return { state: { ...state, active: next }, result: { ok: true } };
    }
    case 'delete': {
      const cal = find(req.id);
      if (!cal) return { state, result: { ok: false, error: 'notFound' } };
      if (req.id === DEFAULT_ID) return { state, result: { ok: false, error: 'cannotDeleteDefault' } };
      if (active.length <= 1) return { state, result: { ok: false, error: 'cannotDeleteLast' } };
      const count = ctx.eventCount(req.id);
      if (count > 0 && !req.reassignTo) {
        return { state, result: { ok: false, error: 'hasEvents', eventCount: count } };
      }
      if (req.reassignTo) {
        if (req.reassignTo === req.id || !find(req.reassignTo)) {
          return { state, result: { ok: false, error: 'invalidReassign' } };
        }
        if (count > 0) ctx.reassign(req.id, req.reassignTo);
      }
      const next = active.filter((c) => c.id !== req.id);
      const defaultCalendarId = state.defaultCalendarId === req.id ? (req.reassignTo ?? next[0]!.id) : state.defaultCalendarId;
      return { state: { active: next, defaultCalendarId }, result: { ok: true } };
    }
    case 'setDefault': {
      if (!find(req.id)) return { state, result: { ok: false, error: 'notFound' } };
      return { state: { ...state, defaultCalendarId: req.id }, result: { ok: true } };
    }
  }
}
