import { Icon } from '../../components/Icon';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { STRINGS, TRASH_RETENTION_DAYS, type NoteListItem, type NoteDoc, type TrashedNote } from '@apollo/shared';
import { useDataSync } from '../../lib/useLive';
import { debounce, wordCount } from '../../lib/debounce';
import { NoteEditor } from '../../components/notes/NoteEditor';
import { plainSnippet } from '../../lib/snippet';
import { EmptyState } from '../../components/EmptyState';
import { InfoTip } from '../../components/InfoTip';
import { NoteRow, UndoToast } from './NoteRow';
import { Modal } from './Modal';
import { FolderMark, FolderMenu } from './FolderMenu';
import { paneSearchInput } from '../../ui/controls';
import * as ui from '../../ui/controls';

type SaveState = 'idle' | 'saving' | 'saved';

type NoteFolder = { id: string; title: string; count: number };
type Sel = { kind: 'note' | 'folder'; id: string } | null;

export function NotesView({ initialNoteId }: { initialNoteId?: string }): React.JSX.Element {
  const n = STRINGS.workspace.notes;
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [sel, setSel] = useState<Sel>(initialNoteId ? { kind: 'note', id: initialNoteId } : null);
  const selectedId = sel?.kind === 'note' ? sel.id : null;
  const setSelectedId = (id: string | null): void => setSel(id ? { kind: 'note', id } : null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [showTrash, setShowTrash] = useState(false);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [failed, setFailed] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());

  // FTS as-you-type, 200ms debounce (E3.3)
  const searchDebounce = useMemo(() => debounce((q: string) => setDebouncedQuery(q), 200), []);
  useEffect(() => {
    searchDebounce(query);
  }, [query, searchDebounce]);

  const { data: notes, reload: reloadNotes } = useDataSync<NoteListItem[]>(['note'], () =>
    window.apollo.call('notes.list', { query: debouncedQuery || undefined, limit: 200 }),
  );
  const { data: folderData, reload: reloadFolders } = useDataSync<NoteFolder[]>(['note'], () => window.apollo.call('noteFolders.list', {}));
  const folders = folderData ?? [];
  const reload = useMemo(
    () => (): void => {
      reloadNotes();
      reloadFolders();
    },
    [reloadNotes, reloadFolders],
  );

  // Re-run the search loader when the debounced query changes.
  useEffect(() => {
    reloadNotes();
  }, [debouncedQuery, reloadNotes]);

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

  const [toast, setToast] = useState<{ restore: Sel; undoTokens: string[]; message?: string } | null>(null);
  // Select mode: tick several notes, then delete them together.
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  // A note being carried to a folder: which folder it is over ('' is the main list).
  const [carrying, setCarrying] = useState(false);
  const [over, setOver] = useState<string | null>(null);

  const all = notes ?? [];
  const searching = Boolean(debouncedQuery);
  const folderIds = new Set(folders.map((f) => f.id));
  const inFolder = (note: NoteListItem): string | null => (note.folderId && folderIds.has(note.folderId) ? note.folderId : null);
  // Searching shows every match in one flat list; otherwise loose pinned notes, folders, then loose notes.
  const pinned = all.filter((x) => x.pinned && (searching || !inFolder(x)));
  const loose = all.filter((x) => !x.pinned && (searching || !inFolder(x)));
  const childrenOf = (folderId: string): NoteListItem[] => {
    const mine = all.filter((x) => inFolder(x) === folderId);
    return [...mine.filter((x) => x.pinned), ...mine.filter((x) => !x.pinned)];
  };
  const selFolder = sel?.kind === 'folder' ? folders.find((f) => f.id === sel.id) ?? null : null;
  const selNote = selectedId ? all.find((x) => x.id === selectedId) ?? null : null;

  const toggle = (id: string): void =>
    setCollapsed((c) => {
      const next = new Set(c);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  // Deleting from the list works like deleting in the editor: to the Trash, with Undo.
  const deleteFromList = (id: string): void => {
    void window.apollo.call('notes.delete', { id }).then(({ undoToken }) => {
      setToast({ restore: { kind: 'note', id }, undoTokens: [undoToken] });
      if (selectedId === id) setSelectedId(null);
      reload();
    });
  };

  const stopSelecting = (): void => {
    setSelecting(false);
    setPicked(new Set());
  };

  const togglePicked = (id: string): void =>
    setPicked((p) => {
      const next = new Set(p);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  // Every ticked note goes to the Trash at once; one Undo brings them all back.
  const deletePicked = (): void => {
    const ids = [...picked];
    if (ids.length === 0) return;
    void Promise.all(ids.map((id) => window.apollo.call('notes.delete', { id }))).then((done) => {
      const [firstId] = ids;
      setToast({ restore: ids.length === 1 && firstId ? { kind: 'note', id: firstId } : null, undoTokens: done.map((d) => d.undoToken), message: ids.length === 1 ? undefined : n.deletedMany(ids.length) });
      if (selectedId && picked.has(selectedId)) setSelectedId(null);
      stopSelecting();
      reload();
    });
  };

  const togglePin = (note: NoteListItem): void => {
    void window.apollo.call('notes.pin', { id: note.id, pinned: !note.pinned }).then(reload);
  };

  // A note let go over a folder moves into it; over the Main strip it leaves its folder.
  const dropNote = (note: NoteListItem, target: string | null): void => {
    setCarrying(false);
    setOver(null);
    if (target === null) return;
    const to = target === '' ? null : target;
    if ((inFolder(note) ?? null) === to) return;
    void window.apollo.call('notes.move', { id: note.id, folderId: to }).then(reload);
  };

  // A folder goes to the Trash with every note in it; Undo brings them all back.
  const deleteFolder = (id: string): void => {
    void window.apollo.call('folders.delete', { id }).then(({ undoToken }) => {
      setToast({ restore: { kind: 'folder', id }, undoTokens: [undoToken] });
      if ((sel?.kind === 'folder' && sel.id === id) || (selNote && inFolder(selNote) === id)) setSel(null);
      reload();
    });
  };

  const createNote = (folderId?: string): void => {
    void window.apollo
      .call('notes.save', { content: '' })
      .then(async (saved) => {
        if (folderId) await window.apollo.call('notes.move', { id: saved.id, folderId });
        setSelectedId(saved.id);
        reload();
      })
      .catch(() => setFailed(true));
  };

  const createFolder = (name: string): void => {
    setFailed(false);
    void window.apollo
      .call('noteFolders.create', { name })
      .then(({ id }) => {
        setCreatingFolder(false);
        setSel({ kind: 'folder', id });
        reload();
      })
      .catch(() => {
        setCreatingFolder(false);
        setFailed(true);
      });
  };

  if (showTrash) return <TrashPane onClose={() => { setShowTrash(false); reload(); }} />;

  const noteRow = (note: NoteListItem): React.JSX.Element => (
    <NoteRow
      key={note.id}
      note={note}
      active={!selecting && note.id === selectedId}
      onClick={() => (selecting ? togglePicked(note.id) : setSelectedId(note.id))}
      onDelete={() => deleteFromList(note.id)}
      onPin={() => togglePin(note)}
      drag={
        searching || selecting
          ? undefined
          : { onStart: () => setCarrying(true), onHover: setOver, onDrop: (target) => dropNote(note, target) }
      }
      selecting={selecting ? { checked: picked.has(note.id) } : undefined}
      highlight={debouncedQuery}
    />
  );
  const dropRing: React.CSSProperties = { borderRadius: 'var(--radius-ctl)', outline: '2px solid var(--accent)', outlineOffset: -2, background: 'var(--accent-soft)' };

  return (
    <div style={{ display: 'flex', height: '100%' }}>
      <aside style={{ width: 280, flexShrink: 0, borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: 'var(--sp-3)', borderBottom: '1px solid var(--border)' }}>
          <input
            ref={searchRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={n.searchPlaceholder}
            aria-label={n.searchPlaceholder}
            style={paneSearchInput}
          />
          <div style={{ position: 'relative', display: 'flex', gap: 'var(--sp-2)', marginTop: 'var(--sp-2)' }}>
            <button onClick={() => createNote()} aria-label={n.newNote} title={n.newNote} style={addBtn}>
              <Icon name="plus" size={14} />
              {n.shortNote}
            </button>
            <button onClick={() => setCreatingFolder((c) => !c)} aria-label={n.newFolder} title={n.newFolder} aria-expanded={creatingFolder} aria-haspopup="menu" style={addBtn}>
              <Icon name="plus" size={14} />
              {n.shortFolder}
            </button>
            {creatingFolder ? (
              <FolderMenu existing={folders.map((f) => f.title)} addLabel={n.folderAdd} onCreate={createFolder} onClose={() => setCreatingFolder(false)} />
            ) : null}
          </div>
          {failed ? <div role="alert" style={{ marginTop: 'var(--sp-2)', fontSize: 'var(--fs-caption)', color: 'var(--danger)' }}>{n.todoCreateFailed}</div> : null}
        </div>
        <div data-note-scroll style={{ flex: 1, overflow: 'auto', padding: 'var(--sp-2)' }}>
          {carrying && !searching ? (
            <div data-drop-folder="" style={{ ...mainStrip, ...(over === '' ? dropRing : null) }}>{n.noFolder}</div>
          ) : null}
          {all.length === 0 && (searching || folders.length === 0) ? (
            notes !== null ? <EmptyState text={searching ? STRINGS.workspace.omni.empty : n.empty} /> : null
          ) : (
            <>
              {pinned.length > 0 ? (
                <>
                  <SectionLabel text={n.pinned} />
                  {pinned.map(noteRow)}
                </>
              ) : null}
              {!searching
                ? folders.map((f) => {
                    const open = !collapsed.has(f.id);
                    const row: NoteListItem = { id: f.id, title: f.title, snippet: n.folderNoteCount(f.count), pinned: false, updatedAt: 0 };
                    return (
                      <div key={f.id} data-drop-folder={f.id} style={over === f.id ? dropRing : undefined}>
                        <NoteRow
                          note={row}
                          active={sel?.kind === 'folder' && sel.id === f.id}
                          leading={<FolderMark open={open} />}
                          onClick={() => {
                            setSel({ kind: 'folder', id: f.id });
                            toggle(f.id);
                          }}
                          onDelete={() => deleteFolder(f.id)}
                          selecting={undefined}
                        />
                        {open ? (
                          <div style={{ paddingLeft: 'var(--sp-5)' }}>
                            {childrenOf(f.id).map(noteRow)}
                            <button type="button" onClick={() => createNote(f.id)} aria-label={n.newNote} title={n.newNote} style={newInFolderBtn}>
                              <Icon name="plus" size={13} />
                              {n.shortNote}
                            </button>
                          </div>
                        ) : null}
                      </div>
                    );
                  })
                : null}
              {loose.map(noteRow)}
            </>
          )}
        </div>
        {selecting ? (
          <div style={{ padding: 'var(--sp-2)', borderTop: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
            <span aria-live="polite" style={{ flex: 1, minWidth: 0, fontSize: 'var(--fs-caption)', color: 'var(--text-2)', paddingLeft: 'var(--sp-2)' }}>{n.selectedCount(picked.size)}</span>
            <button type="button" onClick={deletePicked} disabled={picked.size === 0} style={{ ...footBtn, background: 'var(--danger-fill)', color: '#fff', opacity: picked.size === 0 ? 0.5 : 1, cursor: picked.size === 0 ? 'default' : 'pointer' }}>
              <Icon name="trash" size={14} />
              {n.delete}
            </button>
            <button type="button" onClick={stopSelecting} style={footBtn}>{n.selectDone}</button>
          </div>
        ) : (
          <div style={{ padding: 'var(--sp-2)', borderTop: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 'var(--sp-1)' }}>
            <button onClick={() => setShowTrash(true)} style={{ ...trashBtn, flex: 1 }}>
              <Icon name="trash" size={15} />
              {n.trash}
            </button>
            <button type="button" onClick={() => setSelecting(true)} disabled={all.length === 0} style={footBtn}>{n.select}</button>
          </div>
        )}
      </aside>

      <main style={{ flex: 1, position: 'relative', minWidth: 0 }}>
        {selectedId ? (
          <NoteEditorPane
            key={selectedId}
            noteId={selectedId}
            folders={folders}
            folderId={selNote ? inFolder(selNote) : null}
            onChanged={reload}
            onDeleted={(undoToken) => {
              setToast({ restore: { kind: 'note', id: selectedId }, undoTokens: [undoToken] });
              setSelectedId(null);
              reload();
            }}
          />
        ) : selFolder ? (
          <FolderPane key={selFolder.id} folder={selFolder} notes={childrenOf(selFolder.id)} onChanged={reload} onOpen={setSelectedId} />
        ) : (
          <div style={{ display: 'flex', height: '100%', alignItems: 'center', justifyContent: 'center', color: 'var(--text-3)' }}>{n.emptyEditor}</div>
        )}
      </main>

      {toast ? (
        <UndoToast
          message={toast.message}
          onUndo={() => {
            void Promise.all(toast.undoTokens.map((undoToken) => window.apollo.call('undo.apply', { undoToken }))).then(() => {
              if (toast.restore) setSel(toast.restore);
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

/** A folder: its name, and the notes in it. */
function FolderPane({
  folder,
  notes,
  onChanged,
  onOpen,
}: {
  folder: NoteFolder;
  notes: NoteListItem[];
  onChanged: () => void;
  onOpen: (id: string) => void;
}): React.JSX.Element {
  const n = STRINGS.workspace.notes;
  const [title, setTitle] = useState(folder.title);
  const titleRef = useRef<HTMLInputElement>(null);
  const save = (): void => {
    const next = title.trim();
    if (!next) {
      setTitle(folder.title);
      return;
    }
    if (next !== folder.title) void window.apollo.call('noteFolders.rename', { id: folder.id, name: next }).then(onChanged).catch(() => setTitle(folder.title));
  };
  return (
    <div style={{ height: '100%', overflow: 'auto' }}>
      <div style={{ maxWidth: 640, margin: '0 auto', padding: 'var(--sp-5) var(--sp-4)' }}>
        <input
          ref={titleRef}
          value={title}
          maxLength={60}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => { if (e.key === 'Enter') titleRef.current?.blur(); }}
          aria-label={n.folderName}
          style={folderTitleInput}
        />
        <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-3)', margin: 'var(--sp-1) 0 var(--sp-4)' }}>{n.folderNoteCount(folder.count)}</div>
        {notes.length === 0 ? <EmptyState text={n.folderEmpty} /> : null}
        {notes.map((note) => (
          <button key={note.id} type="button" onClick={() => onOpen(note.id)} style={noteCard}>
            <span style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{note.title || n.untitled}</span>
            <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{plainSnippet(note.snippet ?? '')}</span>
          </button>
        ))}
      </div>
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
            <button autoFocus onClick={() => setAsking(null)} style={ui.secondaryBtn}>{n.cancel}</button>
            <button onClick={confirmed} style={ui.dangerSolidBtn}>
              {asking.kind === 'all' ? n.emptyTrash : n.deleteForever}
            </button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}

function NoteEditorPane({
  noteId,
  folders,
  folderId,
  onChanged,
  onDeleted,
}: {
  noteId: string;
  folders: NoteFolder[];
  folderId: string | null;
  onChanged: () => void;
  onDeleted: (undoToken: string) => void;
}): React.JSX.Element {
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

  const move = (next: string): void => {
    void window.apollo.call('notes.move', { id: noteId, folderId: next || null }).then(onChanged);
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
        {folders.length > 0 ? (
          <select
            className="apollo-select"
            value={folderId ?? ''}
            onChange={(e) => move(e.target.value)}
            aria-label={n.moveToFolder}
            title={n.moveToFolder}
            style={folderSelect}
          >
            <option value="">{n.noFolder}</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>{f.title}</option>
            ))}
          </select>
        ) : null}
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

const trashBtn: React.CSSProperties = {
  width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 'var(--sp-2)', padding: 'var(--sp-2) var(--sp-3)',
  borderRadius: 'var(--radius-ctl)', border: 'none', background: 'transparent', color: 'var(--text-2)',
  cursor: 'pointer', fontSize: 'var(--fs-body)', fontFamily: 'var(--font-sans)',
};
const toolBtn: React.CSSProperties = ui.small(ui.secondaryBtn);
const folderSelect: React.CSSProperties = { ...ui.small(ui.field), width: 'auto', maxWidth: 180, backgroundColor: 'var(--surface)', paddingRight: 28 };
const mainStrip: React.CSSProperties = {
  padding: 'var(--sp-2) var(--sp-3)', marginBottom: 'var(--sp-1)', fontSize: 'var(--fs-caption)', fontWeight: 600, color: 'var(--text-2)',
  borderWidth: 1, borderStyle: 'dashed', borderColor: 'var(--border)', borderRadius: 'var(--radius-ctl)', textAlign: 'center',
};
const footBtn: React.CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 6, padding: 'var(--sp-1) var(--sp-3)', borderRadius: 'var(--radius-ctl)', borderWidth: 0, borderStyle: 'solid', borderColor: 'transparent',
  background: 'var(--surface-2)', color: 'var(--text-1)', fontSize: 'var(--fs-body)', cursor: 'pointer',
};
const addBtn: React.CSSProperties = { ...ui.paneNewBtn, flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 };
const newInFolderBtn: React.CSSProperties = {
  ...ui.linkBtn, display: 'flex', alignItems: 'center', gap: 4, fontSize: 'var(--fs-body)', padding: 'var(--sp-2) var(--sp-3)',
};
const folderTitleInput: React.CSSProperties = {
  width: '100%', border: 'none', outline: 'none', background: 'transparent', color: 'var(--text-1)',
  fontFamily: 'var(--font-sans)', fontSize: 'var(--fs-display)', fontWeight: 700, padding: 0,
};
const noteCard: React.CSSProperties = {
  ...ui.secondaryBtn, width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2,
  textAlign: 'left', marginBottom: 'var(--sp-2)', padding: 'var(--sp-3) var(--sp-4)', minWidth: 0,
};
