import { Icon } from '../../components/Icon';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { STRINGS, TRASH_RETENTION_DAYS, type NoteListItem, type NoteDoc, type TrashedNote } from '@apollo/shared';
import { useDataSync } from '../../lib/useLive';
import { debounce, wordCount } from '../../lib/debounce';
import { NoteEditor } from '../../components/notes/NoteEditor';
import { plainSnippet } from '../../lib/snippet';
import { EmptyState } from '../../components/EmptyState';
import { InfoTip } from '../../components/InfoTip';
import { NotesModeTabs, TodoView, type NotesMode } from './TodoView';
import { NoteRow, UndoToast } from './NoteRow';
import { Modal } from './Modal';

type SaveState = 'idle' | 'saving' | 'saved';

export function NotesView({ initialNoteId, initialTodo = false }: { initialNoteId?: string; initialTodo?: boolean }): React.JSX.Element {
  const n = STRINGS.workspace.notes;
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(initialNoteId ?? null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [showTrash, setShowTrash] = useState(false);
  // A search result that is a To Do folder opens in the To Do tab, with that folder shown.
  const [mode, setMode] = useState<NotesMode>(initialTodo && initialNoteId ? 'todo' : 'notes');

  // FTS as-you-type, 200ms debounce (E3.3)
  const searchDebounce = useMemo(() => debounce((q: string) => setDebouncedQuery(q), 200), []);
  useEffect(() => {
    searchDebounce(query);
  }, [query, searchDebounce]);

  const { data: notes, reload } = useDataSync<NoteListItem[]>(['note'], () =>
    window.apollo.call('notes.list', { query: debouncedQuery || undefined, limit: 200 }),
  );

  // Re-run the search loader when the debounced query changes.
  useEffect(() => {
    reload();
  }, [debouncedQuery, reload]);

  // Cmd/Ctrl+F focuses search
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        searchRef.current?.focus();
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const [toast, setToast] = useState<{ noteId: string; undoToken: string } | null>(null);

  const pinned = (notes ?? []).filter((x) => x.pinned);
  const unpinned = (notes ?? []).filter((x) => !x.pinned);

  // Deleting from the list works like deleting in the editor: to the Trash, with Undo.
  const deleteFromList = (id: string): void => {
    void window.apollo.call('notes.delete', { id }).then(({ undoToken }) => {
      setToast({ noteId: id, undoToken });
      if (selectedId === id) setSelectedId(null);
      reload();
    });
  };

  const createNote = (): void => {
    void window.apollo.call('notes.save', { content: '' }).then((saved) => {
      setSelectedId(saved.id);
      reload();
    });
  };

  if (mode === 'todo') return <TodoView initialFolderId={initialTodo ? initialNoteId : undefined} tabs={<NotesModeTabs mode={mode} onChange={setMode} />} />;

  if (showTrash) return <TrashPane onClose={() => { setShowTrash(false); reload(); }} />;

  return (
    <div style={{ display: 'flex', height: '100%' }}>
      <aside style={{ width: 280, flexShrink: 0, borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: 'var(--sp-3)', borderBottom: '1px solid var(--border)' }}>
          <NotesModeTabs mode={mode} onChange={setMode} />
          <input
            ref={searchRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={n.searchPlaceholder}
            style={searchInput}
          />
          <button onClick={createNote} style={{ ...newBtn, marginTop: 'var(--sp-2)' }}>{n.newNote}</button>
        </div>
        <div style={{ flex: 1, overflow: 'auto', padding: 'var(--sp-2)' }}>
          {(notes ?? []).length === 0 ? (
            <EmptyState text={n.empty} />
          ) : (
            <>
              {pinned.length > 0 ? (
                <>
                  <SectionLabel text={n.pinned} />
                  {pinned.map((note) => (
                    <NoteRow key={note.id} note={note} active={note.id === selectedId} onClick={() => setSelectedId(note.id)} onDelete={() => deleteFromList(note.id)} />
                  ))}
                </>
              ) : null}
              {unpinned.map((note) => (
                <NoteRow key={note.id} note={note} active={note.id === selectedId} onClick={() => setSelectedId(note.id)} onDelete={() => deleteFromList(note.id)} />
              ))}
            </>
          )}
        </div>
        <div style={{ padding: 'var(--sp-2)', borderTop: '1px solid var(--border)' }}>
          <button onClick={() => setShowTrash(true)} style={trashBtn}>
            <Icon name="trash" size={15} />
            {n.trash}
          </button>
        </div>
      </aside>

      <main style={{ flex: 1, position: 'relative' }}>
        {selectedId ? (
          <NoteEditorPane
            key={selectedId}
            noteId={selectedId}
            onChanged={reload}
            onDeleted={(undoToken) => {
              setToast({ noteId: selectedId, undoToken });
              setSelectedId(null);
              reload();
            }}
          />
        ) : (
          <div style={{ display: 'flex', height: '100%', alignItems: 'center', justifyContent: 'center', color: 'var(--text-3)' }}>{n.emptyEditor}</div>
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

const DAY_MS = 24 * 60 * 60 * 1000;

/** Deleted notes: restore one, or remove it (or all of them) for good. */
function TrashPane({ onClose }: { onClose: () => void }): React.JSX.Element {
  const n = STRINGS.workspace.notes;
  const { data: trashed, reload } = useDataSync<TrashedNote[]>(['note'], () => window.apollo.call('notes.trash', {}));
  // Removing for good asks first, in a window of its own, so one slip cannot lose a note.
  const [asking, setAsking] = useState<{ kind: 'one'; id: string } | { kind: 'all' } | null>(null);
  const items = trashed ?? [];
  const [now] = useState(() => Date.now());

  const restore = (id: string): void => {
    void window.apollo.call('notes.restore', { id }).then(reload);
  };
  const confirmed = (): void => {
    const a = asking;
    setAsking(null);
    if (a?.kind === 'one') void window.apollo.call('notes.purge', { id: a.id }).then(reload);
    else if (a?.kind === 'all') void window.apollo.call('notes.emptyTrash', {}).then(reload);
  };

  return (
    <div style={{ height: '100%', overflow: 'auto' }}>
      <div style={{ maxWidth: 640, margin: '0 auto', padding: 'var(--sp-4)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)', marginBottom: 'var(--sp-3)' }}>
          <h2 style={{ fontSize: 'var(--fs-display)', margin: 0, display: 'flex', alignItems: 'center', gap: 'var(--sp-1)' }}>
            {n.trash}
            <InfoTip text={n.trashInfo(TRASH_RETENTION_DAYS)} align="start" />
          </h2>
          <div style={{ flex: 1 }} />
          {items.length > 0 ? (
            <button onClick={() => setAsking({ kind: 'all' })} style={{ ...toolBtn, color: 'var(--danger)' }}>{n.emptyTrash}</button>
          ) : null}
          <button onClick={onClose} style={toolBtn}>{n.trashBack}</button>
        </div>
        {items.length === 0 ? (
          <EmptyState text={n.trashEmpty} />
        ) : (
          items.map((note) => {
            const left = Math.max(1, Math.ceil((note.deletedAt + TRASH_RETENTION_DAYS * DAY_MS - now) / DAY_MS));
            return (
              <div key={note.id} style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-3)', padding: 'var(--sp-2) var(--sp-3)', borderBottom: '1px solid var(--border)' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 'var(--fs-body)', fontWeight: 500, color: 'var(--text-1)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {note.title || n.untitled}
                  </div>
                  <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-3)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {n.daysLeft(left)}
                    {note.snippet ? ` · ${plainSnippet(note.snippet)}` : ''}
                  </div>
                </div>
                <button onClick={() => restore(note.id)} style={toolBtn}>{n.restore}</button>
                <button onClick={() => setAsking({ kind: 'one', id: note.id })} style={{ ...toolBtn, color: 'var(--danger)' }}>{n.deleteForever}</button>
              </div>
            );
          })
        )}
      </div>
      {asking ? (
        <Modal onClose={() => setAsking(null)} width={380}>
          <h2 style={{ fontSize: 'var(--fs-title)', margin: '0 0 var(--sp-2)' }}>{asking.kind === 'all' ? n.emptyTrashTitle : n.deleteForeverTitle}</h2>
          <p style={{ margin: '0 0 var(--sp-4)', fontSize: 'var(--fs-body)', color: 'var(--text-2)' }}>
            {asking.kind === 'all' ? n.emptyTrashBody(items.length) : n.deleteForeverBody}
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--sp-2)' }}>
            <button autoFocus onClick={() => setAsking(null)} style={{ ...toolBtn, borderRadius: 999, padding: 'var(--sp-1) var(--sp-4)', fontSize: 'var(--fs-body)' }}>{n.cancel}</button>
            <button onClick={confirmed} style={{ padding: 'var(--sp-1) var(--sp-4)', borderRadius: 999, border: 'none', background: 'var(--danger)', color: '#fff', cursor: 'pointer', fontSize: 'var(--fs-body)', fontFamily: 'var(--font-sans)' }}>
              {asking.kind === 'all' ? n.emptyTrash : n.deleteForever}
            </button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}

function NoteEditorPane({ noteId, onChanged, onDeleted }: { noteId: string; onChanged: () => void; onDeleted: (undoToken: string) => void }): React.JSX.Element {
  const n = STRINGS.workspace.notes;
  // L4: the note is a TipTap document; `content` is the derived plain-text
  // mirror main regenerates on save (used here for word count + link previews).
  const [doc, setDoc] = useState<NoteDoc | null>(null);
  const [content, setContent] = useState<string | null>(null);
  const [pinned, setPinned] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>('idle');

  useEffect(() => {
    let alive = true;
    void Promise.all([
      window.apollo.call('notes.get', { id: noteId }),
      window.apollo.call('notes.getDoc', { id: noteId }),
    ]).then(([note, d]) => {
      if (!alive) return;
      setContent(note.content);
      setPinned(note.pinned);
      setDoc(d.doc as NoteDoc);
    });
    return () => {
      alive = false;
    };
  }, [noteId]);

  // Autosave: 800ms debounce + on blur + on unmount/window-close (E3.3),
  // now saving the doc; main regenerates the mirror so FTS stays in step.
  const save = useMemo(
    () =>
      debounce((next: NoteDoc) => {
        setSaveState('saving');
        void window.apollo.call('notes.saveDoc', { id: noteId, doc: next }).then((saved) => {
          setContent(saved.content);
          setSaveState('saved');
          onChanged();
        });
      }, 800),
    [noteId, onChanged],
  );

  useEffect(() => {
    const flushNow = (): void => save.flush();
    window.addEventListener('beforeunload', flushNow);
    return () => {
      save.flush(); // on unmount (switching notes / closing)
      window.removeEventListener('beforeunload', flushNow);
    };
  }, [save]);

  if (content === null || doc === null) return <div style={{ padding: 'var(--sp-6)', color: 'var(--text-3)' }}>…</div>;

  const onEdit = (next: NoteDoc): void => {
    setSaveState('saving');
    save(next);
  };

  const togglePin = (): void => {
    const next = !pinned;
    setPinned(next);
    void window.apollo.call('notes.pin', { id: noteId, pinned: next }).then(onChanged);
  };

  const del = (): void => {
    save.cancel();
    void window.apollo.call('notes.delete', { id: noteId }).then((r) => onDeleted(r.undoToken));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 'var(--sp-2)', padding: 'var(--sp-3) var(--sp-4)', borderBottom: '1px solid var(--border)' }}>
        <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-3)', marginRight: 'auto' }}>
          {saveState === 'saving' ? n.saving : saveState === 'saved' ? n.saved : ''}
        </span>
        <button onClick={togglePin} style={toolBtn}>{pinned ? n.unpin : n.pin}</button>
        <button onClick={del} style={{ ...toolBtn, color: 'var(--danger)' }}>{n.delete}</button>
      </div>
      <div style={{ flex: 1, minHeight: 0, display: 'flex', padding: 'var(--sp-4)' }}>
        <NoteEditor autoFocus doc={doc} onChange={onEdit} onBlur={() => save.flush()} />
      </div>
      <LinkPreviews content={content} />
      <div style={{ padding: 'var(--sp-2) var(--sp-4)', borderTop: '1px solid var(--border)', fontSize: 'var(--fs-caption)', color: 'var(--text-3)' }}>
        {n.words(wordCount(content))}
      </div>
    </div>
  );
}

/** I4: bare URLs on their own line get an inline Preview affordance (link.preview). */
export function bareUrls(content: string): string[] {
  const out: string[] = [];
  for (const line of content.split('\n')) {
    const t = line.trim();
    if (/^https?:\/\/\S+$/.test(t) && !out.includes(t)) out.push(t);
  }
  return out.slice(0, 5);
}

function LinkPreviews({ content }: { content: string }): React.JSX.Element | null {
  const urls = bareUrls(content);
  if (urls.length === 0) return null;
  return (
    <div style={{ padding: 'var(--sp-2) var(--sp-4)', borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}>
      {urls.map((u) => (
        <LinkPreviewRow key={u} url={u} />
      ))}
    </div>
  );
}

function LinkPreviewRow({ url }: { url: string }): React.JSX.Element {
  const [state, setState] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [preview, setPreview] = useState<{ title: string; summary: string; siteName: string } | null>(null);

  const load = (): void => {
    setState('loading');
    void window.apollo.call('link.preview', { url }).then((r) => {
      if (r.ok) {
        setPreview({ title: r.title, summary: r.summary, siteName: r.siteName });
        setState('done');
      } else {
        setState('error');
      }
    });
  };

  return (
    <div style={{ fontSize: 'var(--fs-caption)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
        <span style={{ color: 'var(--text-3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>{url}</span>
        {state === 'idle' ? (
          <button onClick={load} style={{ ...toolBtn, fontSize: 'var(--fs-caption)' }}>{STRINGS.cards.preview}</button>
        ) : state === 'loading' ? (
          <span style={{ color: 'var(--text-3)' }}>…</span>
        ) : null}
      </div>
      {state === 'done' && preview ? (
        <div style={{ marginTop: 'var(--sp-1)', paddingLeft: 'var(--sp-2)', borderLeft: '2px solid var(--border)' }}>
          <div style={{ color: 'var(--text-3)' }}>{preview.siteName}</div>
          <div style={{ color: 'var(--text-1)', fontWeight: 500 }}>{preview.title}</div>
          {preview.summary ? <div style={{ color: 'var(--text-2)' }}>{preview.summary}</div> : null}
        </div>
      ) : null}
      {state === 'error' ? <div style={{ color: 'var(--text-3)', marginTop: 'var(--sp-1)' }}>{STRINGS.workspace.notes.previewFailed}</div> : null}
    </div>
  );
}

function SectionLabel({ text }: { text: string }): React.JSX.Element {
  return <div style={{ fontSize: 'var(--fs-caption)', textTransform: 'uppercase', letterSpacing: 0.5, color: 'var(--text-3)', padding: 'var(--sp-2) var(--sp-3) var(--sp-1)' }}>{text}</div>;
}

const searchInput: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box', fontFamily: 'var(--font-sans)', fontSize: 'var(--fs-body)',
  padding: 'var(--sp-2) var(--sp-3)', border: '1px solid var(--border)', borderRadius: 'var(--radius-ctl)',
  background: 'var(--bg)', color: 'var(--text-1)', outline: 'none',
};
const newBtn: React.CSSProperties = {
  width: '100%', padding: 'var(--sp-2)', borderRadius: 'var(--radius-ctl)', border: '1px solid var(--border)',
  background: 'var(--surface)', color: 'var(--text-1)', cursor: 'pointer', fontSize: 'var(--fs-body)', fontFamily: 'var(--font-sans)',
};
const trashBtn: React.CSSProperties = {
  width: '100%', display: 'flex', alignItems: 'center', gap: 'var(--sp-2)', padding: 'var(--sp-2) var(--sp-3)',
  borderRadius: 'var(--radius-ctl)', border: 'none', background: 'transparent', color: 'var(--text-2)',
  cursor: 'pointer', fontSize: 'var(--fs-body)', fontFamily: 'var(--font-sans)', textAlign: 'left',
};
const toolBtn: React.CSSProperties = {
  padding: 'var(--sp-1) var(--sp-3)', borderRadius: 'var(--radius-ctl)', border: '1px solid var(--border)',
  background: 'transparent', color: 'var(--text-1)', cursor: 'pointer', fontSize: 'var(--fs-caption)', fontFamily: 'var(--font-sans)',
};
