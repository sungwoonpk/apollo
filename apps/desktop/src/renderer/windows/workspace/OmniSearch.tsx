import React, { useEffect, useMemo, useRef, useState } from 'react';
import { fmtDate, STRINGS, type EventDTO, type InvokeRes, type RecallItem } from '@apollo/shared';
import { Highlight } from '../../components/Highlight';

const DEBOUNCE_MS = 150;
const MAX_TOTAL = 10;

type FoundNote = InvokeRes<'notes.find'>[number];

type Row =
  | { group: 'notes'; item: FoundNote }
  | { group: 'events'; item: EventDTO }
  | { group: 'facts'; item: RecallItem };

export interface OmniSearchProps {
  onClose: () => void;
  onNavigate: (target: { view: 'notes'; noteId: string; todo: boolean } | { view: 'calendar'; dateIso: string }) => void;
}

/** G6 omnisearch: one input, results grouped Notes / Events / Facts, keyboard nav. */
export function OmniSearch({ onClose, onNavigate }: OmniSearchProps): React.JSX.Element {
  const [query, setQuery] = useState('');
  const [notes, setNotes] = useState<FoundNote[]>([]);
  const [facts, setFacts] = useState<RecallItem[]>([]);
  const [events, setEvents] = useState<EventDTO[]>([]);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const q = query.trim();
    let stale = false;
    const h = setTimeout(() => {
      if (q.length < 2) {
        setNotes([]);
        setFacts([]);
        setEvents([]);
        return;
      }
      // An answer for older text must not replace one for what is typed now, and a failed search leaves its group empty.
      void window.apollo.call('notes.find', { query: q, limit: 4 }).then((r) => { if (!stale) setNotes(r); }).catch(() => { if (!stale) setNotes([]); });
      // Memory is matched by meaning, so keep only what really has the typed text in it.
      void window.apollo
        .call('recall.query', { query: q, kinds: ['fact'], limit: 8 })
        .then((f) => { if (!stale) setFacts(f.filter((x) => `${x.title} ${x.snippet}`.toLowerCase().includes(q.toLowerCase())).slice(0, 4)); })
        .catch(() => { if (!stale) setFacts([]); });
      void window.apollo.call('events.search', { query: q }).then((e) => { if (!stale) setEvents(e.slice(0, 4)); }).catch(() => { if (!stale) setEvents([]); });
    }, DEBOUNCE_MS);
    return () => {
      stale = true;
      clearTimeout(h);
    };
  }, [query]);

  const rows = useMemo<Row[]>(() => {
    const r: Row[] = [
      ...notes.map((item) => ({ group: 'notes' as const, item })),
      ...events.map((item) => ({ group: 'events' as const, item })),
      ...facts.map((item) => ({ group: 'facts' as const, item })),
    ];
    return r.slice(0, MAX_TOTAL);
  }, [notes, events, facts]);

  // Clamp the active index to the current result count rather than resetting via an effect.
  const activeIdx = rows.length === 0 ? 0 : Math.min(active, rows.length - 1);

  const activate = (row: Row): void => {
    if (row.group === 'notes') onNavigate({ view: 'notes', noteId: row.item.id, todo: row.item.todo });
    else if (row.group === 'events') onNavigate({ view: 'calendar', dateIso: new Date(row.item.startTs).toISOString().slice(0, 10) });
    else void window.apollo.call('settings.open', {}); // facts → Privacy memory table
    onClose();
  };

  const onKeyDown = (e: React.KeyboardEvent): void => {
    if (e.key === 'Escape') { onClose(); e.preventDefault(); }
    else if (e.key === 'ArrowDown') { setActive(Math.min(rows.length - 1, activeIdx + 1)); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { setActive(Math.max(0, activeIdx - 1)); e.preventDefault(); }
    else if (e.key === 'Enter') { const row = rows[activeIdx]; if (row) activate(row); e.preventDefault(); }
  };

  return (
    <div
      className="apollo-scrim"
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, background: 'var(--scrim)', display: 'flex', justifyContent: 'center', alignItems: 'flex-start', paddingTop: '14vh', zIndex: 1000 }}
    >
      <div
        className="apollo-dialog"
        onClick={(e) => e.stopPropagation()}
        style={{ width: 560, maxWidth: '92vw', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-card)', boxShadow: 'var(--shadow-card)', overflow: 'hidden' }}
      >
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={STRINGS.workspace.omni.placeholder}
          style={{ width: '100%', boxSizing: 'border-box', padding: 'var(--sp-4)', fontSize: 'var(--fs-title)', border: 'none', borderBottom: '1px solid var(--border)', background: 'transparent', color: 'var(--text-1)', outline: 'none' }}
        />
        <div style={{ maxHeight: '46vh', overflowY: 'auto' }}>
          {query.trim().length >= 2 && rows.length === 0 ? (
            <div style={{ padding: 'var(--sp-4)', color: 'var(--text-3)', fontSize: 'var(--fs-body)' }}>{STRINGS.workspace.omni.empty}</div>
          ) : null}
          {renderGroup(STRINGS.workspace.omni.notes, rows, 'notes', activeIdx, rows, activate, setActive, query)}
          {renderGroup(STRINGS.workspace.omni.events, rows, 'events', activeIdx, rows, activate, setActive, query)}
          {renderGroup(STRINGS.workspace.omni.facts, rows, 'facts', activeIdx, rows, activate, setActive, query)}
        </div>
      </div>
    </div>
  );
}

function renderGroup(
  label: string,
  rows: Row[],
  group: Row['group'],
  active: number,
  allRows: Row[],
  activate: (r: Row) => void,
  setActive: (i: number) => void,
  query: string,
): React.JSX.Element | null {
  const groupRows = rows.filter((r) => r.group === group);
  if (groupRows.length === 0) return null;
  return (
    <div>
      <div style={{ padding: 'var(--sp-2) var(--sp-4)', fontSize: 'var(--fs-caption)', color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</div>
      {groupRows.map((row) => {
        const idx = allRows.indexOf(row);
        const title = row.item.title;
        const sub = row.group === 'events' ? fmtDate(row.item.startTs, 'short', { tz: row.item.tz }) : row.item.snippet;
        const key = row.group === 'notes' ? row.item.id : row.group === 'events' ? row.item.id : row.item.chunkId;
        return (
          <button
            key={`${row.group}-${key}`}
            onMouseEnter={() => setActive(idx)}
            onClick={() => activate(row)}
            style={{ display: 'block', width: '100%', textAlign: 'left', border: 'none', cursor: 'pointer', padding: 'var(--sp-2) var(--sp-4)', background: idx === active ? 'var(--accent-soft)' : 'transparent' }}
          >
            <div style={{ fontSize: 'var(--fs-body)', color: 'var(--text-1)', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              <Highlight text={title} query={query} />
              {row.group === 'notes' && row.item.todo ? <span style={{ marginLeft: 'var(--sp-2)', fontSize: 'var(--fs-caption)', fontWeight: 500, color: 'var(--text-2)' }}>{STRINGS.workspace.omni.todoTag}</span> : null}
            </div>
            <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {row.group === 'events' ? sub : <Highlight text={sub} query={query} />}
            </div>
          </button>
        );
      })}
    </div>
  );
}
