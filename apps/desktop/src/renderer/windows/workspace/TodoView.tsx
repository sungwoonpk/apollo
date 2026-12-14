import React, { useEffect, useRef, useState } from 'react';
import { STRINGS, type NoteListItem } from '@apollo/shared';
import { useDataSync } from '../../lib/useLive';
import { EmptyState } from '../../components/EmptyState';
import { Icon } from '../../components/Icon';
import { InfoTip } from '../../components/InfoTip';
import { NoteRow, UndoToast } from './NoteRow';

interface Folder {
  id: string;
  title: string;
  open: number;
  done: number;
}

interface Entry {
  index: number;
  text: string;
  checked: boolean;
}

export type NotesMode = 'notes' | 'todo';

/** The Notes / To Do switch, shown at the top of both halves of Notes. */
export function NotesModeTabs({ mode, onChange }: { mode: NotesMode; onChange: (mode: NotesMode) => void }): React.JSX.Element {
  const n = STRINGS.workspace.notes;
  const tab = (id: NotesMode, label: string): React.JSX.Element => (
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
      {tab('todo', n.todoTab)}
    </div>
  );
}

/**
 * To Do: folders on the left, the to-dos of the chosen folder on the right,
 * laid out like Notes. A folder is a note under the hood (see main/notes/todos.ts).
 */
export function TodoView({ tabs, initialFolderId }: { tabs: React.ReactNode; initialFolderId?: string }): React.JSX.Element {
  const n = STRINGS.workspace.notes;
  const { data, reload } = useDataSync<Folder[]>(['note'], () => window.apollo.call('todos.folders', {}));
  const folders = data ?? [];
  const [selectedId, setSelectedId] = useState<string | null>(initialFolderId ?? null);
  const [creating, setCreating] = useState(false);
  const [toast, setToast] = useState<{ noteId: string; undoToken: string } | null>(null);

  // Something is always open when there is something to open.
  const selected = folders.find((f) => f.id === selectedId) ?? folders[0] ?? null;

  const [failed, setFailed] = useState(false);
  const create = (name: string): void => {
    setFailed(false);
    void window.apollo
      .call('todos.createFolder', { name })
      .then(({ id }) => {
        setCreating(false);
        setSelectedId(id);
        reload();
      })
      // Say so rather than leave the menu looking dead.
      .catch(() => {
        setCreating(false);
        setFailed(true);
      });
  };
  const remove = (id: string): void => {
    void window.apollo.call('notes.delete', { id }).then(({ undoToken }) => {
      setToast({ noteId: id, undoToken });
      reload();
    });
  };

  return (
    <div style={{ display: 'flex', height: '100%' }}>
      <aside style={{ width: 280, flexShrink: 0, borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: 'var(--sp-3)', borderBottom: '1px solid var(--border)' }}>
          {tabs}
          <div style={{ position: 'relative' }}>
            <button onClick={() => setCreating((c) => !c)} aria-expanded={creating} aria-haspopup="menu" style={addMainBtn}>
              <Icon name="plus" size={14} />
              {n.todoAddFolder}
            </button>
            {failed ? <div role="alert" style={{ marginTop: 'var(--sp-2)', fontSize: 'var(--fs-caption)', color: 'var(--danger)' }}>{n.todoCreateFailed}</div> : null}
            {creating ? <NewFolderMenu existing={folders.map((f) => f.title)} onCreate={create} onClose={() => setCreating(false)} /> : null}
          </div>
        </div>
        <div style={{ flex: 1, overflow: 'auto', padding: 'var(--sp-2)' }}>
          {folders.length === 0 ? (
            <EmptyState text={n.todoNoFolders} />
          ) : (
            folders.map((f) => {
              const row: NoteListItem = { id: f.id, title: f.title, snippet: n.todoProgress(f.done, f.open + f.done), pinned: false, updatedAt: 0 };
              return <NoteRow key={f.id} note={row} active={f.id === selected?.id} onClick={() => setSelectedId(f.id)} onDelete={() => remove(f.id)} />;
            })
          )}
        </div>
      </aside>

      <main style={{ flex: 1, position: 'relative', minWidth: 0 }}>
        {selected ? (
          <FolderPane key={selected.id} folder={selected} onChanged={reload} />
        ) : (
          <div style={{ display: 'flex', height: '100%', alignItems: 'center', justifyContent: 'center', color: 'var(--text-3)' }}>{n.todoPickFolder}</div>
        )}
      </main>

      {toast ? (
        <UndoToast
          onUndo={() => {
            void window.apollo.call('undo.apply', { undoToken: toast.undoToken }).then(() => {
              setSelectedId(toast.noteId);
              setToast(null);
              reload();
            });
          }}
          onExpire={() => setToast(null)}
        />
      ) : null}
    </div>
  );
}

/** What the Add button opens: common folder names to pick, and a way to name one yourself. */
function NewFolderMenu({ existing, onCreate, onClose }: { existing: string[]; onCreate: (name: string) => void; onClose: () => void }): React.JSX.Element {
  const n = STRINGS.workspace.notes;
  const [custom, setCustom] = useState(false);
  const [name, setName] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const taken = new Set(existing.map((e) => e.trim().toLowerCase()));
  const presets = n.todoPresets.filter((p) => !taken.has(p.toLowerCase()));

  // Pressing anywhere else, or Escape, puts it away.
  useEffect(() => {
    const away = (e: MouseEvent): void => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) onClose();
    };
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', away);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('mousedown', away);
      window.removeEventListener('keydown', key);
    };
  }, [onClose]);

  return (
    <div ref={rootRef} role="menu" style={menuCard}>
      {!custom ? (
        <>
          {presets.map((p) => (
            <button key={p} type="button" role="menuitem" onClick={() => onCreate(p)} style={menuItem}>{p}</button>
          ))}
          <button type="button" role="menuitem" onClick={() => setCustom(true)} style={{ ...menuItem, color: 'var(--accent)', fontWeight: 500 }}>{n.todoCustomName}</button>
        </>
      ) : (
        <div style={{ display: 'flex', gap: 'var(--sp-2)', padding: 'var(--sp-1)' }}>
          <input
            autoFocus
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && name.trim()) { e.preventDefault(); onCreate(name.trim()); } }}
            placeholder={n.todoCustomName}
            aria-label={n.todoCustomName}
            style={{ ...pillInput, flex: 1, minWidth: 0 }}
          />
          <button type="button" disabled={!name.trim()} onClick={() => onCreate(name.trim())} style={{ ...addBtn, opacity: name.trim() ? 1 : 0.5, cursor: name.trim() ? 'pointer' : 'default' }}>
            {n.todoAddFolder}
          </button>
        </div>
      )}
    </div>
  );
}

/** One folder: its name, a box to add to-dos, and the to-dos with check marks. */
function FolderPane({ folder, onChanged }: { folder: Folder; onChanged: () => void }): React.JSX.Element {
  const n = STRINGS.workspace.notes;
  const { data, reload } = useDataSync<Entry[]>(['note'], () => window.apollo.call('todos.items', { folderId: folder.id }), [folder.id]);
  const items = data ?? [];
  const [title, setTitle] = useState(folder.title);
  const [text, setText] = useState('');
  const titleRef = useRef<HTMLInputElement>(null);

  const both = (): void => {
    reload();
    onChanged();
  };
  const saveTitle = (): void => {
    const next = title.trim();
    if (!next) { setTitle(folder.title); return; }
    if (next !== folder.title) void window.apollo.call('todos.renameFolder', { id: folder.id, name: next }).then(onChanged).catch(() => setTitle(folder.title));
  };
  const add = (): void => {
    const value = text.trim();
    if (!value) return;
    setText('');
    void window.apollo.call('todos.addItem', { folderId: folder.id, text: value }).then(both).catch(both);
  };
  const toggle = (i: Entry): void => {
    void window.apollo.call('todos.setItem', { folderId: folder.id, index: i.index, checked: !i.checked }).then(both).catch(both);
  };
  const removeItem = (i: Entry): void => {
    void window.apollo.call('todos.removeItem', { folderId: folder.id, index: i.index }).then(both).catch(both);
  };

  return (
    <div style={{ height: '100%', overflow: 'auto' }}>
      <div style={{ maxWidth: 640, margin: '0 auto', padding: 'var(--sp-5) var(--sp-4)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-1)' }}>
          <input
            ref={titleRef}
            value={title}
            maxLength={60}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={saveTitle}
            onKeyDown={(e) => { if (e.key === 'Enter') titleRef.current?.blur(); }}
            aria-label={n.todoFolderName}
            style={{ flex: 1, minWidth: 0, border: 'none', outline: 'none', background: 'transparent', color: 'var(--text-1)', fontFamily: 'var(--font-sans)', fontSize: 'var(--fs-display)', fontWeight: 700, padding: 0 }}
          />
          <InfoTip text={n.todoInfo} align="end" />
        </div>
        <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-3)', margin: 'var(--sp-1) 0 var(--sp-4)' }}>
          {n.todoProgress(folder.done, folder.open + folder.done)}
        </div>

        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
          placeholder={n.todoAdd}
          aria-label={n.todoAdd}
          style={{ ...pillInput, marginBottom: 'var(--sp-3)' }}
        />

        {data !== null && items.length === 0 ? <EmptyState text={n.todoEmpty} /> : null}
        {items.map((i) => (
          <label key={i.index} style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--sp-3)', padding: 'var(--sp-2) var(--sp-3)', borderBottom: '1px solid var(--border)', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={i.checked}
              onChange={() => toggle(i)}
              style={{ marginTop: 3, accentColor: 'var(--accent)', width: 16, height: 16, flexShrink: 0 }}
            />
            {/* A done to-do stays where it is, with a line through it. */}
            <span style={{ flex: 1, fontSize: 'var(--fs-body)', color: i.checked ? 'var(--text-3)' : 'var(--text-1)', textDecoration: i.checked ? 'line-through' : 'none', overflowWrap: 'anywhere' }}>
              {i.text}
            </span>
            <button
              type="button"
              aria-label={n.todoRemove}
              title={n.todoRemove}
              onClick={(e) => { e.preventDefault(); removeItem(i); }}
              style={{ width: 24, height: 24, padding: 0, border: 'none', borderRadius: '50%', background: 'transparent', color: 'var(--text-3)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
            >
              <Icon name="close" size={13} />
            </button>
          </label>
        ))}
      </div>
    </div>
  );
}

const addMainBtn: React.CSSProperties = {
  width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 'var(--sp-2)', borderRadius: 999,
  border: 'none', background: 'var(--accent)', color: '#fff', cursor: 'pointer', fontSize: 'var(--fs-body)', fontFamily: 'var(--font-sans)', fontWeight: 500,
};
const menuCard: React.CSSProperties = {
  position: 'absolute', top: 'calc(100% + 6px)', left: 0, right: 0, zIndex: 30, maxHeight: 320, overflowY: 'auto',
  padding: 'var(--sp-1)', borderRadius: 16, background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-card)',
  display: 'flex', flexDirection: 'column',
};
const menuItem: React.CSSProperties = {
  textAlign: 'left', border: 'none', background: 'transparent', color: 'var(--text-1)', cursor: 'pointer',
  padding: 'var(--sp-2) var(--sp-3)', borderRadius: 10, fontSize: 'var(--fs-body)', fontFamily: 'var(--font-sans)',
};
const pillInput: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box', fontFamily: 'var(--font-sans)', fontSize: 'var(--fs-body)',
  padding: 'var(--sp-2) var(--sp-4)', border: '1px solid var(--border)', borderRadius: 999,
  background: 'var(--bg)', color: 'var(--text-1)', outline: 'none',
};
const addBtn: React.CSSProperties = {
  padding: 'var(--sp-1) var(--sp-4)', borderRadius: 999, border: 'none', background: 'var(--accent)', color: '#fff',
  fontSize: 'var(--fs-body)', fontFamily: 'var(--font-sans)', flexShrink: 0,
};
