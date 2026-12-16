import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { DateTime } from 'luxon';
import { fmtDate, fmtDateIso, fmtTime, STRINGS } from '@apollo/shared';
import { Icon } from './Icon';
import { minutesBetween, monthGrid, quarterHours } from '../lib/whenPicker';

/**
 * A date and a time to pick, never to type: the date opens a small month, the
 * time a list in quarter hours. The time is left out for an all-day event.
 * Values are wall-clock: YYYY-MM-DD and HH:mm.
 */
export function WhenPicker({
  label,
  date,
  time,
  sundayFirst,
  minDate,
  lengthFrom,
  onChange,
}: {
  label: string;
  date: string;
  time: string | null;
  sundayFirst: boolean;
  /** Days before this one cannot be picked (an end never comes before its start). */
  minDate?: string;
  /** For an end time: the start, so each choice also says how long the event runs. */
  lengthFrom?: string;
  onChange: (date: string, time: string | null) => void;
}): React.JSX.Element {
  const e = STRINGS.workspace.editor;
  const [open, setOpen] = useState<'date' | 'time' | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (ev: MouseEvent): void => {
      if (rootRef.current && !rootRef.current.contains(ev.target as Node)) setOpen(null);
    };
    // Escape closes only the list, not the whole editor around it.
    const key = (ev: KeyboardEvent): void => {
      if (ev.key === 'Escape') {
        ev.stopPropagation();
        setOpen(null);
      }
    };
    window.addEventListener('mousedown', away);
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('mousedown', away);
      window.removeEventListener('keydown', key, true);
    };
  }, [open]);

  return (
    <div style={{ marginBottom: 'var(--sp-3)' }}>
      <span style={{ display: 'block', fontSize: 'var(--fs-caption)', color: 'var(--text-2)', marginBottom: 'var(--sp-1)' }}>{label}</span>
      <div ref={rootRef} style={{ position: 'relative', display: 'flex', gap: 'var(--sp-2)' }}>
        <button
          type="button"
          aria-label={`${label}: ${e.pickDate}`}
          aria-expanded={open === 'date'}
          onClick={() => setOpen((o) => (o === 'date' ? null : 'date'))}
          style={{ ...pill, flex: 1, justifyContent: 'flex-start', ...(open === 'date' ? pillOn : null) }}
        >
          <Icon name="calendar" size={14} />
          {fmtDateIso(date, 'weekday-date')}
          {date.slice(0, 4) !== String(DateTime.local().year) ? `, ${date.slice(0, 4)}` : ''}
        </button>
        {time !== null ? (
          <button
            type="button"
            aria-label={`${label}: ${e.pickTime}`}
            aria-expanded={open === 'time'}
            onClick={() => setOpen((o) => (o === 'time' ? null : 'time'))}
            style={{ ...pill, width: 128, justifyContent: 'center', ...(open === 'time' ? pillOn : null) }}
          >
            {wallTime(time)}
          </button>
        ) : null}
        {open === 'date' ? (
          <MonthCard
            value={date}
            minDate={minDate}
            sundayFirst={sundayFirst}
            onPick={(d) => {
              setOpen(null);
              onChange(d, time);
            }}
          />
        ) : null}
        {open === 'time' && time !== null ? (
          <TimeList
            value={time}
            date={date}
            lengthFrom={lengthFrom}
            onPick={(t) => {
              setOpen(null);
              onChange(date, t);
            }}
          />
        ) : null}
      </div>
    </div>
  );
}

/** HH:mm shown in the user's 12 or 24 hour style. */
function wallTime(hhmm: string): string {
  return fmtTime(DateTime.fromISO(`2000-01-01T${hhmm}`, { zone: 'utc' }).toMillis(), { tz: 'UTC' });
}

function MonthCard({ value, minDate, maxDate, sundayFirst, align = 'start', onPick }: {
  /** The picked day, or null when none is picked yet (the month of today opens). */
  value: string | null;
  minDate?: string;
  maxDate?: string;
  sundayFirst: boolean;
  /** Which edge of the button the card lines up with: the end keeps a button near the right edge from pushing it out. */
  align?: 'start' | 'end';
  onPick: (date: string) => void;
}): React.JSX.Element {
  const e = STRINGS.workspace.editor;
  const [page, setPage] = useState(() => DateTime.fromISO(value ?? DateTime.local().toISODate() ?? '', { zone: 'utc' }).startOf('month'));
  const days = monthGrid(page.year, page.month, sundayFirst);
  const today = DateTime.local().toISODate() ?? '';
  const week = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'] as const;
  const heads = sundayFirst ? (['SU', ...week.slice(0, 6)] as const) : week;
  const turn = (months: number): void => setPage((p) => p.plus({ months }));

  return (
    <div role="dialog" aria-label={e.pickDate} className="apollo-pop" style={{ ...card, ...(align === 'end' ? { right: 0, transformOrigin: 'top right' } : { left: 0, transformOrigin: 'top left' }), width: 280, padding: 'var(--sp-3)' }}>
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 'var(--sp-2)' }}>
        <span style={{ flex: 1, fontWeight: 600, fontSize: 'var(--fs-body)', paddingLeft: 'var(--sp-1)' }}>{fmtDate(page.toMillis(), 'month-year', { tz: 'UTC' })}</span>
        <button type="button" aria-label={e.prevMonth} onClick={() => turn(-1)} style={roundBtn}>
          <span style={{ display: 'inline-flex', transform: 'rotate(180deg)' }}><Icon name="chevron" size={12} /></span>
        </button>
        <button type="button" aria-label={e.nextMonth} onClick={() => turn(1)} style={roundBtn}>
          <Icon name="chevron" size={12} />
        </button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 2, textAlign: 'center' }}>
        {heads.map((d) => (
          <span key={d} style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-3)', padding: '2px 0' }}>{(e.weekdayNames[d] ?? d).charAt(0)}</span>
        ))}
        {days.map((d) => {
          const inMonth = Number(d.slice(5, 7)) === page.month;
          const picked = value !== null && d === value;
          const blocked = (minDate !== undefined && d < minDate) || (maxDate !== undefined && d > maxDate);
          return (
            <button
              key={d}
              type="button"
              disabled={blocked}
              aria-pressed={picked}
              onClick={() => onPick(d)}
              style={{
                ...dayBtn,
                background: picked ? 'var(--accent)' : 'transparent',
                color: picked ? '#fff' : blocked ? 'var(--text-3)' : inMonth ? 'var(--text-1)' : 'var(--text-3)',
                border: d === today && !picked ? '1px solid var(--accent)' : '1px solid transparent',
                fontWeight: picked || d === today ? 600 : 400,
                opacity: blocked ? 0.4 : 1,
                cursor: blocked ? 'default' : 'pointer',
              }}
            >
              {Number(d.slice(8, 10))}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function TimeList({ value, date, lengthFrom, onPick }: { value: string; date: string; lengthFrom?: string; onPick: (time: string) => void }): React.JSX.Element {
  const e = STRINGS.workspace.editor;
  const listRef = useRef<HTMLDivElement>(null);
  const pickedRef = useRef<HTMLButtonElement>(null);
  // An end on the start's day only offers times after the start.
  const slots = quarterHours().filter((t) => !lengthFrom || minutesBetween(lengthFrom, `${date}T${t}`) > 0);
  const shown = slots.includes(value) ? slots : [...slots, value].sort();

  // Open with the current time in the middle of the list.
  useLayoutEffect(() => {
    const list = listRef.current;
    const picked = pickedRef.current;
    if (list && picked) list.scrollTop = picked.offsetTop - list.clientHeight / 2 + picked.clientHeight / 2;
  }, []);

  return (
    <div ref={listRef} role="listbox" aria-label={e.pickTime} className="apollo-pop" style={{ ...card, right: 0, transformOrigin: 'top right', width: lengthFrom ? 210 : 150, maxHeight: 260, overflowY: 'auto', padding: 'var(--sp-1)' }}>
      {shown.map((t) => {
        const picked = t === value;
        return (
          <button
            key={t}
            ref={picked ? pickedRef : undefined}
            type="button"
            role="option"
            aria-selected={picked}
            onClick={() => onPick(t)}
            style={{ ...timeRow, background: picked ? 'var(--accent)' : 'transparent', color: picked ? '#fff' : 'var(--text-1)' }}
          >
            <span>{wallTime(t)}</span>
            {lengthFrom ? <span style={{ color: picked ? '#fff' : 'var(--text-3)', fontSize: 'var(--fs-caption)' }}>{e.eventLength(minutesBetween(lengthFrom, `${date}T${t}`))}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

const pill: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 'var(--sp-2)', minWidth: 0, whiteSpace: 'nowrap', lineHeight: 1.25,
  padding: 'var(--sp-2) var(--sp-3)', borderRadius: 'var(--radius-ctl)', borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--border)', background: 'var(--bg)',
  color: 'var(--text-1)', fontFamily: 'var(--font-sans)', fontSize: 'var(--fs-body)', cursor: 'pointer', textAlign: 'left',
  transition: 'border-color 120ms ease, box-shadow 120ms ease',
};
/** The compact size: as tall as the priority numbers, fully round, on the same soft wash. */
const chip: React.CSSProperties = {
  // The icon has about 2px of empty space inside its frame; take it off the left so the icon and the word sit centered together.
  height: 26, padding: '0 10px 0 8px', gap: 6, borderRadius: 999, borderColor: 'transparent', background: 'var(--accent-soft)', fontSize: 'var(--fs-caption)',
};
const pillOn: React.CSSProperties = { borderColor: 'var(--accent)', boxShadow: '0 0 0 3px var(--accent-soft)' };
const card: React.CSSProperties = {
  position: 'absolute', top: 'calc(100% + 6px)', zIndex: 40, boxSizing: 'border-box',
  borderRadius: 'var(--radius-card)', background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-card)',
};
const roundBtn: React.CSSProperties = {
  width: 28, height: 28, padding: 0, borderRadius: '50%', border: 'none', background: 'transparent', color: 'var(--text-2)',
  cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
};
const dayBtn: React.CSSProperties = {
  width: 34, height: 34, margin: '0 auto', padding: 0, borderRadius: '50%', fontFamily: 'var(--font-sans)', fontSize: 'var(--fs-body)',
};
const timeRow: React.CSSProperties = {
  width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--sp-2)',
  padding: 'var(--sp-2) var(--sp-3)', border: 'none', borderRadius: 'var(--radius-ctl)', cursor: 'pointer',
  fontFamily: 'var(--font-sans)', fontSize: 'var(--fs-body)', textAlign: 'left',
};

/**
 * A date that may be empty: a round button that shows the day, or the word for it when there is none,
 * and opens the small month. A set date has an x to clear it. Values are YYYY-MM-DD.
 */
export function DateButton({
  value,
  placeholder,
  clearLabel,
  sundayFirst,
  minDate,
  maxDate,
  compact = false,
  align = 'start',
  onChange,
}: {
  value: string | null;
  placeholder: string;
  clearLabel: string;
  sundayFirst: boolean;
  minDate?: string;
  maxDate?: string;
  /** The small round size that sits in a row of chips, such as the priority numbers. */
  compact?: boolean;
  /** Line the month up with the button's right edge, for a button near the right of a card. */
  align?: 'start' | 'end';
  onChange: (date: string | null) => void;
}): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (ev: MouseEvent): void => {
      if (rootRef.current && !rootRef.current.contains(ev.target as Node)) setOpen(false);
    };
    const key = (ev: KeyboardEvent): void => {
      if (ev.key === 'Escape') {
        ev.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', away);
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('mousedown', away);
      window.removeEventListener('keydown', key, true);
    };
  }, [open]);

  const thisYear = String(DateTime.local().year);
  return (
    <div ref={rootRef} style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        style={{ ...pill, ...(compact ? chip : null), ...(open ? pillOn : null), color: value ? 'var(--text-1)' : 'var(--text-2)', ...(compact ? null : { paddingLeft: 'calc(var(--sp-3) - 2px)' }), paddingRight: value ? (compact ? 26 : 30) : undefined }}
      >
        <Icon name="calendar" size={compact ? 12 : 14} />
        {value ? `${fmtDateIso(value, 'date')}${value.slice(0, 4) !== thisYear ? `, ${value.slice(0, 4)}` : ''}` : placeholder}
      </button>
      {value ? (
        <button
          type="button"
          aria-label={clearLabel}
          title={clearLabel}
          onClick={() => onChange(null)}
          style={{ ...roundBtn, position: 'absolute', right: compact ? 2 : 4, width: 22, height: 22 }}
        >
          <Icon name="close" size={11} />
        </button>
      ) : null}
      {open ? (
        <MonthCard
          value={value}
          minDate={minDate}
          maxDate={maxDate}
          sundayFirst={sundayFirst}
          align={align}
          onPick={(d) => {
            setOpen(false);
            onChange(d);
          }}
        />
      ) : null}
    </div>
  );
}
