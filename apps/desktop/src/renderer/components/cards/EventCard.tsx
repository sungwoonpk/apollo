import React, { useState } from 'react';
import { fireControl } from '../../lib/controlDispatch';
import { fmtDate, fmtRange, STRINGS, type EventDTO } from '@apollo/shared';
import { buttonStyle } from './TimerCard';
import { eventToIcs } from '../../lib/ics';

function timeRange(e: EventDTO): string {
  const day = fmtDate(e.startTs, 'weekday-date', { tz: e.tz });
  if (e.allDay) return `${day} · ${STRINGS.cards.allDay}`;
  return `${day} · ${fmtRange(e.startTs, e.endTs, { tz: e.tz })}`;
}

export function EventCard({ event }: { event: EventDTO }): React.JSX.Element {
  const [deleted, setDeleted] = useState(false);
  const [copied, setCopied] = useState(false);

  const del = (): void => {
    void fireControl('event.delete', { id: event.id }).then(() => setDeleted(true));
  };
  const copyIcs = (): void => {
    void navigator.clipboard.writeText(eventToIcs(event)).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    });
  };

  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--sp-3)', opacity: deleted ? 0.5 : 1 }}>
      <div>
        <div style={{ fontSize: 'var(--fs-title)', fontWeight: 500, textDecoration: deleted ? 'line-through' : 'none', display: 'flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
          <span style={{ width: 9, height: 9, borderRadius: '50%', background: event.color, flexShrink: 0 }} />
          {event.title}
        </div>
        <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-2)', marginTop: 'var(--sp-1)' }}>{timeRange(event)}</div>
        {event.location ? (
          <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-3)', marginTop: 'var(--sp-1)' }}>{event.location}</div>
        ) : null}
      </div>
      {!deleted ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-1)', flexShrink: 0 }}>
          <button onClick={copyIcs} style={buttonStyle}>{copied ? STRINGS.cards.copied : STRINGS.cards.copyIcs}</button>
          <button onClick={del} style={buttonStyle}>{STRINGS.cards.delete}</button>
        </div>
      ) : null}
    </div>
  );
}

/** Just the times, for a list whose heading already names the day. */
function timesOnly(e: EventDTO): string {
  return e.allDay ? STRINGS.cards.allDay : fmtRange(e.startTs, e.endTs, { tz: e.tz });
}

export function EventListCard({ title, events }: { title: string; events: EventDTO[] }): React.JSX.Element {
  const shown = events.slice(0, 5);
  const more = events.length - shown.length;
  // When the heading is the day itself ("Tuesday, December 15"), each row repeating it is noise.
  const oneDay = shown.length > 0 && shown.every((e) => fmtDate(e.startTs, 'weekday-full', { tz: e.tz }) === title);
  return (
    <div>
      <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-3)', marginBottom: 'var(--sp-2)' }}>{title}</div>
      {shown.map((e, i) => (
        <div key={`${e.id}-${e.startTs}-${i}`} style={{ display: 'flex', alignItems: 'baseline', gap: 'var(--sp-2)', padding: 'var(--sp-1) 0', borderTop: i > 0 ? '1px solid var(--border)' : 'none' }}>
          <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: '50%', background: e.color, flexShrink: 0, alignSelf: 'center' }} />
          <span style={{ fontWeight: 500, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.title}</span>
          <span style={{ color: 'var(--text-2)', fontSize: 'var(--fs-caption)', flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>{oneDay ? timesOnly(e) : timeRange(e)}</span>
        </div>
      ))}
      {more > 0 ? (
        <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-3)', marginTop: 'var(--sp-1)' }}>{STRINGS.cards.moreEvents(more)}</div>
      ) : null}
    </div>
  );
}
