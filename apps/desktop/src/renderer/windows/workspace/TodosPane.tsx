import React, { useMemo, useState } from 'react';
import { STRINGS } from '@apollo/shared';
import { useDataSync } from '../../lib/useLive';
import { EmptyState } from '../../components/EmptyState';
import { InfoTip } from '../../components/InfoTip';

interface Todo {
  noteId: string;
  noteTitle: string;
  index: number;
  text: string;
  checked: boolean;
}

/** The Notes / To Dos switch, shown at the top of both halves of Notes. */
export function NotesModeTabs({ mode, onChange }: { mode: 'notes' | 'todos'; onChange: (mode: 'notes' | 'todos') => void }): React.JSX.Element {
  const n = STRINGS.workspace.notes;
  const tab = (id: 'notes' | 'todos', label: string): React.JSX.Element => (
    <button
      key={id}
      type="button"
      role="tab"
      aria-selected={mode === id}
      onClick={() => onChange(id)}
      style={{
        flex: 1, padding: 'var(--sp-1) var(--sp-3)', border: 'none', borderRadius: 999, cursor: 'pointer',
        fontSize: 'var(--fs-body)', fontFamily: 'var(--font-sans)', fontWeight: mode === id ? 600 : 400,
        background: mode === id ? 'var(--surface)' : 'transparent', color: mode === id ? 'var(--text-1)' : 'var(--text-2)',
        boxShadow: mode === id ? 'var(--shadow-card)' : 'none',
      }}
    >
      {label}
    </button>
  );
  return (
    <div role="tablist" style={{ display: 'flex', gap: 2, padding: 2, borderRadius: 999, background: 'var(--accent-soft)', marginBottom: 'var(--sp-3)' }}>
      {tab('notes', n.notesTab)}
      {tab('todos', n.todosTab)}
    </div>
  );
}

/**
 * Every checklist item from every note in one place. Items are not stored here:
 * checking one checks it in its note, and a note's name opens that note.
 */
export function TodosPane({ onOpenNote, tabs }: { onOpenNote: (noteId: string) => void; tabs: React.ReactNode }): React.JSX.Element {
  const n = STRINGS.workspace.notes;
  const { data, reload } = useDataSync<Todo[]>(['note'], () => window.apollo.call('notes.todos', {}));
  const [text, setText] = useState('');
  const [showDone, setShowDone] = useState(false);

  const all = data ?? [];
  const open = all.filter((t) => !t.checked);
  const done = all.filter((t) => t.checked);
  // Open items grouped by their note, in the order the notes came.
  const groups = useMemo(() => {
    const map = new Map<string, { title: string; items: Todo[] }>();
    for (const t of open) {
      const g = map.get(t.noteId) ?? { title: t.noteTitle, items: [] };
      g.items.push(t);
      map.set(t.noteId, g);
    }
    return [...map.entries()];
  }, [open]);

  const toggle = (t: Todo): void => {
    void window.apollo.call('notes.setTodo', { noteId: t.noteId, index: t.index, checked: !t.checked }).then(reload).catch(reload);
  };
  const add = (): void => {
    const value = text.trim();
    if (!value) return;
    setText('');
    void window.apollo.call('notes.addTodo', { text: value }).then(reload).catch(reload);
  };

  return (
    <div style={{ height: '100%', overflow: 'auto' }}>
      <div style={{ maxWidth: 640, margin: '0 auto', padding: 'var(--sp-4)' }}>
        <div style={{ maxWidth: 240, margin: '0 auto' }}>{tabs}</div>
        <h2 style={{ fontSize: 'var(--fs-display)', margin: '0 0 var(--sp-3)', display: 'flex', alignItems: 'center', gap: 'var(--sp-1)' }}>
          {n.todosTab}
          <InfoTip text={n.todosInfo} align="start" />
        </h2>

        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
          placeholder={n.todoAdd}
          aria-label={n.todoAdd}
          style={{
            width: '100%', boxSizing: 'border-box', fontFamily: 'var(--font-sans)', fontSize: 'var(--fs-body)',
            padding: 'var(--sp-2) var(--sp-4)', border: '1px solid var(--border)', borderRadius: 999,
            background: 'var(--bg)', color: 'var(--text-1)', outline: 'none', marginBottom: 'var(--sp-4)',
          }}
        />

        {data !== null && open.length === 0 ? <EmptyState text={n.todosEmpty} /> : null}

        {groups.map(([noteId, g]) => (
          <section key={noteId} style={{ marginBottom: 'var(--sp-4)' }}>
            <button
              type="button"
              onClick={() => onOpenNote(noteId)}
              style={{ border: 'none', background: 'transparent', padding: 0, marginBottom: 'var(--sp-1)', cursor: 'pointer', fontFamily: 'var(--font-sans)', fontSize: 'var(--fs-caption)', textTransform: 'uppercase', letterSpacing: 0.5, color: 'var(--text-3)' }}
            >
              {g.title || n.untitled}
            </button>
            {g.items.map((t) => <TodoRow key={`${t.noteId}-${t.index}`} todo={t} onToggle={toggle} />)}
          </section>
        ))}

        {done.length > 0 ? (
          <section>
            <button
              type="button"
              onClick={() => setShowDone((v) => !v)}
              aria-expanded={showDone}
              style={{ border: 'none', background: 'transparent', padding: 0, marginBottom: 'var(--sp-1)', cursor: 'pointer', fontFamily: 'var(--font-sans)', fontSize: 'var(--fs-caption)', color: 'var(--text-3)' }}
            >
              {n.todosDone(done.length)} {showDone ? '▾' : '▸'}
            </button>
            {showDone ? done.map((t) => <TodoRow key={`${t.noteId}-${t.index}`} todo={t} onToggle={toggle} />) : null}
          </section>
        ) : null}
      </div>
    </div>
  );
}

function TodoRow({ todo, onToggle }: { todo: Todo; onToggle: (t: Todo) => void }): React.JSX.Element {
  return (
    <label style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--sp-3)', padding: 'var(--sp-2) var(--sp-3)', borderBottom: '1px solid var(--border)', cursor: 'pointer' }}>
      <input
        type="checkbox"
        checked={todo.checked}
        onChange={() => onToggle(todo)}
        style={{ marginTop: 3, accentColor: 'var(--accent)', width: 16, height: 16, flexShrink: 0 }}
      />
      <span style={{ fontSize: 'var(--fs-body)', color: todo.checked ? 'var(--text-3)' : 'var(--text-1)', textDecoration: todo.checked ? 'line-through' : 'none', overflowWrap: 'anywhere' }}>
        {todo.text}
      </span>
    </label>
  );
}
