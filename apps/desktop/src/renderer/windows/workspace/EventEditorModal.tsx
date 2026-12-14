import React, { useMemo, useState } from 'react';
import { DateTime } from 'luxon';
import { calendarsSnapshot, CALENDAR_PALETTE, fmtDateIso, STRINGS, type CalendarCollection } from '@apollo/shared';
import { Modal } from './Modal';
import { Toggle } from '../../components/Toggle';
import { CalendarSwatches } from '../../components/CalendarSwatches';
import { Icon } from '../../components/Icon';
import { useSettings } from '../../lib/useLive';
import { buildRRule, detectPreset, isValidRRule, weekdayOf, weeklyDays, weeklyRule, type RecurrencePreset, type Weekday } from '../../lib/recurrence';
import { Choice } from '../../components/Choice';
import { numberOptions } from '../../lib/choices';

export interface EditorInitial {
  id?: string;
  title: string;
  startIso: string;         // local-zone ISO for the datetime-local inputs
  endIso: string;
  allDay: boolean;
  tz: string;
  rrule: string | null;
  location: string;
  notes: string;
  reminderMin: number | null;
  isRecurring: boolean;     // whether editing touches a recurring series
  occStartTs?: number;      // for scope=single edits
  calendarId?: string;      // I1 calendar membership
  readOnly?: boolean;       // I7: synced read-only calendars reject local edits
}

export interface EditorResult {
  id?: string;
  title: string;
  startIso: string;
  endIso: string;
  allDay: boolean;
  tz: string;
  rrule: string | null;
  location: string;
  notes: string;
  reminderMin: number | null;
  calendarId: string;
}

/** Minutes before the start; -1 is no reminder. */
const REMINDERS = [-1, 0, 5, 10, 15, 30, 60, 120, 1440];

const COMMON_TZS = [
  'America/Los_Angeles', 'America/Denver', 'America/Chicago', 'America/New_York',
  'UTC', 'Europe/London', 'Europe/Paris', 'Asia/Tokyo', 'Australia/Sydney',
];

export function EventEditorModal({
  initial,
  onSave,
  onDelete,
  onClose,
  saveError,
}: {
  initial: EditorInitial;
  onSave: (r: EditorResult) => void;
  onDelete?: () => void;
  onClose: () => void;
  /** Why the last save was refused (for example a read-only calendar); shown above the buttons. */
  saveError?: string | null;
}): React.JSX.Element {
  const e = STRINGS.workspace.editor;
  const [title, setTitle] = useState(initial.title);
  const [allDay, setAllDay] = useState(initial.allDay);
  const [startIso, setStartIso] = useState(initial.startIso.slice(0, 16));
  const [endIso, setEndIso] = useState(initial.endIso.slice(0, 16));
  const [tz, setTz] = useState(initial.tz);
  const [preset, setPreset] = useState<RecurrencePreset>(detectPreset(initial.rrule, initial.startIso));
  const [customRrule, setCustomRrule] = useState(preset === 'custom' ? (initial.rrule ?? '') : '');
  const [location, setLocation] = useState(initial.location);
  const [notes, setNotes] = useState(initial.notes);
  const [reminderMin, setReminderMin] = useState(initial.reminderMin ?? -1);
  const settings = useSettings();
  const calendars: CalendarCollection[] = settings?.calendars.active ?? calendarsSnapshot();
  const [calendarId, setCalendarId] = useState(initial.calendarId ?? settings?.calendars.defaultCalendarId ?? calendars[0]?.id ?? 'default');

  const weekdayLabel = useMemo(() => fmtDateIso(startIso, 'weekday-long'), [startIso]);
  const dayOfMonth = useMemo(() => DateTime.fromISO(startIso).day, [startIso]);

  const customValid = preset !== 'custom' || isValidRRule(customRrule);
  const timesValid = DateTime.fromISO(startIso).isValid && DateTime.fromISO(endIso).isValid && endIso >= startIso;
  const canSave = title.trim().length > 0 && timesValid && customValid;

  const tzOptions = useMemo(() => {
    const set = new Set([tz, ...COMMON_TZS]);
    return [...set];
  }, [tz]);

  const save = (): void => {
    if (!canSave) return;
    onSave({
      id: initial.id,
      title: title.trim(),
      startIso,
      endIso,
      allDay,
      tz,
      rrule: buildRRule(preset, startIso, customRrule),
      location: location.trim(),
      notes: notes.trim(),
      reminderMin: reminderMin < 0 ? null : reminderMin,
      calendarId,
    });
  };

  return (
    <Modal onClose={onClose} width={460}>
      <h2 style={{ fontSize: 'var(--fs-title)', margin: '0 0 var(--sp-4)' }}>{e.title}</h2>

      <Field label={e.titleField}>
        <input autoFocus value={title} onChange={(ev) => setTitle(ev.target.value)} style={input} />
      </Field>

      <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 'var(--sp-3)', fontSize: 'var(--fs-body)' }}>
        {e.allDay}
        <Toggle checked={allDay} onChange={setAllDay} ariaLabel={e.allDay} />
      </label>

      <div>
        <Field label={e.start}>
          <input type={allDay ? 'date' : 'datetime-local'} value={allDay ? startIso.slice(0, 10) : startIso} onChange={(ev) => setStartIso(allDay ? `${ev.target.value}T00:00` : ev.target.value)} style={input} />
        </Field>
        <Field label={e.end}>
          <input type={allDay ? 'date' : 'datetime-local'} value={allDay ? endIso.slice(0, 10) : endIso} onChange={(ev) => setEndIso(allDay ? `${ev.target.value}T23:59` : ev.target.value)} style={input} />
        </Field>
      </div>
      {!timesValid ? <ErrorLine text={e.invalidTime} /> : null}

      <CalendarField calendars={calendars} value={calendarId} onChange={setCalendarId} />

      <Field label={e.timezone}>
        <select value={tz} onChange={(ev) => setTz(ev.target.value)} style={input}>
          {tzOptions.map((z) => (
            <option key={z} value={z}>{z}</option>
          ))}
        </select>
      </Field>

      <Field label={e.recurrence}>
        <select
          value={preset}
          onChange={(ev) => {
            const next = ev.target.value as RecurrencePreset;
            // Start with the event's own day picked, so the choice is never empty.
            if (next === 'custom' && !customRrule) setCustomRrule(weeklyRule([weekdayOf(startIso)]));
            setPreset(next);
          }}
          style={input}
        >
          <option value="none">{e.recNone}</option>
          <option value="daily">{e.recDaily}</option>
          <option value="weekly">{e.recWeekly(weekdayLabel)}</option>
          <option value="weekdays">{e.recWeekdays}</option>
          <option value="monthly">{e.recMonthly(dayOfMonth)}</option>
          <option value="custom">{e.recCustom}</option>
        </select>
      </Field>
      {preset === 'custom' ? (
        // A rule that is not just days (every other week, say) shows no day picked and is kept unless one is.
        <div style={{ marginBottom: 'var(--sp-3)' }}>
          <DayPicker value={weeklyDays(customRrule) ?? []} sundayFirst={settings?.profile.weekStart === 'sunday'} onChange={(days) => setCustomRrule(weeklyRule(days))} />
          {!customValid ? <div role="alert" style={{ color: 'var(--danger)', fontSize: 'var(--fs-caption)', marginTop: 'var(--sp-2)' }}>{e.invalidRrule}</div> : null}
        </div>
      ) : null}

      <Field label={e.location}>
        <input value={location} onChange={(ev) => setLocation(ev.target.value)} style={input} />
      </Field>

      <Field label={e.notes}>
        <textarea value={notes} onChange={(ev) => setNotes(ev.target.value)} rows={3} style={{ ...input, resize: 'vertical' }} />
      </Field>

      <Field label={e.reminder}>
        <Choice value={reminderMin} options={numberOptions(REMINDERS, e.reminderChoice)} currentLabel={e.reminderChoice} onChange={setReminderMin} ariaLabel={e.reminder} fieldStyle={input} />
      </Field>

      {saveError ? <ErrorLine text={saveError} /> : null}

      <div style={{ display: 'flex', gap: 'var(--sp-2)', marginTop: 'var(--sp-4)', justifyContent: 'space-between' }}>
        <div>
          {onDelete ? (
            <button onClick={onDelete} style={{ ...ghost, color: 'var(--danger)', borderColor: 'var(--danger)' }}>{e.delete}</button>
          ) : null}
        </div>
        <div style={{ display: 'flex', gap: 'var(--sp-2)' }}>
          <button onClick={onClose} style={ghost}>{e.cancel}</button>
          <button onClick={save} disabled={!canSave} style={{ ...primary, opacity: canSave ? 1 : 0.5 }}>{e.save}</button>
        </div>
      </div>
    </Modal>
  );
}

function DayPicker({ value, sundayFirst, onChange }: { value: Weekday[]; sundayFirst: boolean; onChange: (days: Weekday[]) => void }): React.JSX.Element {
  const week: Weekday[] = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
  const shown: Weekday[] = sundayFirst ? ['SU', ...week.slice(0, 6)] : week;
  return (
    <div style={{ display: 'flex', gap: 'var(--sp-2)' }}>
      {shown.map((day) => {
        const on = value.includes(day);
        const name = STRINGS.workspace.editor.weekdayNames[day] ?? day;
        return (
          <button
            key={day}
            type="button"
            aria-label={name}
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((d) => d !== day) : [...value, day])}
            style={{
              width: 34, height: 34, padding: 0, borderRadius: '50%', cursor: 'pointer', fontSize: 'var(--fs-body)', fontFamily: 'var(--font-sans)',
              border: `1px solid ${on ? 'var(--accent)' : 'var(--border)'}`, background: on ? 'var(--accent)' : 'transparent', color: on ? '#fff' : 'var(--text-1)',
            }}
          >
            {name.charAt(0)}
          </button>
        );
      })}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }): React.JSX.Element {
  return (
    <label style={{ display: 'block', marginBottom: 'var(--sp-3)', minWidth: 0 }}>
      <span style={{ display: 'block', fontSize: 'var(--fs-caption)', color: 'var(--text-2)', marginBottom: 'var(--sp-1)' }}>{label}</span>
      {children}
    </label>
  );
}

function ErrorLine({ text }: { text: string }): React.JSX.Element {
  return <div style={{ color: 'var(--danger)', fontSize: 'var(--fs-caption)', marginTop: 'calc(-1 * var(--sp-2))', marginBottom: 'var(--sp-2)' }}>{text}</div>;
}

const input: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  fontFamily: 'var(--font-sans)',
  fontSize: 'var(--fs-body)',
  padding: 'var(--sp-2) var(--sp-3)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-ctl)',
  background: 'var(--bg)',
  color: 'var(--text-1)',
  outline: 'none',
};
const primary: React.CSSProperties = {
  padding: 'var(--sp-2) var(--sp-5)', borderRadius: 'var(--radius-ctl)', border: '1px solid var(--accent)',
  background: 'var(--accent)', color: '#fff', cursor: 'pointer', fontSize: 'var(--fs-body)', fontFamily: 'var(--font-sans)',
};
const ghost: React.CSSProperties = {
  padding: 'var(--sp-2) var(--sp-4)', borderRadius: 'var(--radius-ctl)', border: '1px solid var(--border)',
  background: 'transparent', color: 'var(--text-1)', cursor: 'pointer', fontSize: 'var(--fs-body)', fontFamily: 'var(--font-sans)',
};

/**
 * The calendar choice with the two things people look for next to it: a way to
 * add a calendar and a way to change its color, both without leaving the editor.
 */
function CalendarField({ calendars, value, onChange }: { calendars: CalendarCollection[]; value: string; onChange: (id: string) => void }): React.JSX.Element {
  const e = STRINGS.workspace.editor;
  const [recoloring, setRecoloring] = useState(false);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [newColor, setNewColor] = useState<string>(CALENDAR_PALETTE[0]!);
  const current = calendars.find((c) => c.id === value);
  const used = new Set(calendars.map((c) => c.color.toLowerCase()));

  const startAdding = (): void => {
    setNewColor(CALENDAR_PALETTE.find((c) => !used.has(c.toLowerCase())) ?? CALENDAR_PALETTE[0]!);
    setName('');
    setRecoloring(false);
    setAdding(true);
  };
  const add = (): void => {
    const trimmed = name.trim();
    if (!trimmed) return;
    void window.apollo.call('calendars.crud', { op: 'create', name: trimmed, color: newColor }).then((r) => {
      if (r.ok && r.id) onChange(r.id);
      setAdding(false);
    });
  };

  return (
    <Field label={e.calendar}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
        <button
          type="button"
          aria-label={e.colorLabel}
          aria-expanded={recoloring}
          onClick={() => { setRecoloring((r) => !r); setAdding(false); }}
          style={{ width: 20, height: 20, padding: 0, borderRadius: '50%', border: 'none', cursor: 'pointer', flexShrink: 0, background: current?.color ?? 'var(--accent)' }}
        />
        <select value={value} onChange={(ev) => onChange(ev.target.value)} style={{ ...input, borderRadius: 999, padding: 'var(--sp-2) var(--sp-4)' }}>
          {calendars.map((c) => (
            <option key={c.id} value={c.id}>{c.name}{c.readOnly ? ` (${e.readOnly})` : ''}</option>
          ))}
        </select>
        <button
          type="button"
          onClick={startAdding}
          aria-expanded={adding}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0, whiteSpace: 'nowrap',
            padding: 'var(--sp-2) var(--sp-3)', borderRadius: 999, border: 'none', cursor: 'pointer',
            background: 'var(--accent-soft)', color: 'var(--accent)', fontSize: 'var(--fs-body)', fontFamily: 'var(--font-sans)', fontWeight: 500,
          }}
        >
          <Icon name="plus" size={14} />
          {e.newCalendar}
        </button>
      </div>
      {recoloring && current ? (
        <div style={{ marginTop: 'var(--sp-3)' }}>
          <CalendarSwatches
            value={current.color}
            onPick={(color) => void window.apollo.call('calendars.crud', { op: 'recolor', id: current.id, color })}
          />
        </div>
      ) : null}
      {adding ? (
        <div style={{ marginTop: 'var(--sp-3)', display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)', padding: 'var(--sp-4)', borderRadius: 16, background: 'var(--surface)', border: '1px solid var(--border)' }}>
          <input
            autoFocus
            value={name}
            onChange={(ev) => setName(ev.target.value)}
            onKeyDown={(ev) => {
              if (ev.key === 'Enter') { ev.preventDefault(); add(); }
              else if (ev.key === 'Escape') { ev.stopPropagation(); setAdding(false); }
            }}
            placeholder={e.calendarName}
            style={{ ...input, borderRadius: 999, padding: 'var(--sp-2) var(--sp-4)' }}
          />
          <CalendarSwatches value={newColor} onPick={setNewColor} />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--sp-2)' }}>
            <button type="button" onClick={() => setAdding(false)} style={{ ...ghost, borderRadius: 999, padding: 'var(--sp-1) var(--sp-4)' }}>{e.cancel}</button>
            <button type="button" onClick={add} disabled={!name.trim()} style={{ ...primary, borderRadius: 999, padding: 'var(--sp-1) var(--sp-4)', opacity: name.trim() ? 1 : 0.5, cursor: name.trim() ? 'pointer' : 'default', whiteSpace: 'nowrap' }}>{e.addCalendar}</button>
          </div>
        </div>
      ) : null}
    </Field>
  );
}
