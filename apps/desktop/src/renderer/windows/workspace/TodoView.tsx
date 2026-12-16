import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { STRINGS, type InvokeRes, type NoteListItem, type TodoPriority } from '@apollo/shared';
import { useDataSync, useSettings } from '../../lib/useLive';
import { EmptyState } from '../../components/EmptyState';
import { Icon } from '../../components/Icon';
import { RoundCheck } from '../../components/RoundCheck';
import { Highlight } from '../../components/Highlight';
import { InfoTip } from '../../components/InfoTip';
import { Select } from '../../components/Select';
import { DateButton } from '../../components/WhenPicker';
import { PriorityChip, PriorityPicker } from './PriorityPicker';
import { NoteRow, UndoToast } from './NoteRow';
import { FolderMark } from './FolderMenu';
import { AddMenu } from './AddMenu';
import { TrashPane } from './TrashPane';
import { Collapse } from '../../components/Collapse';
import * as ui from '../../ui/controls';
import { datesLabel, isOverdue, sortTodos, TODO_SORTS, todayIso, type TodoItem, type TodoSort } from './todoModel';

type Folder = InvokeRes<'todos.tree'>[number];
type List = Folder['lists'][number];
type Selection = { kind: 'folder'; id: string } | { kind: 'list'; id: string };

const SORT_KEY = 'apollo.todo.sort';
/** How long a ticked to-do waits in place, so the tick is seen, before it slides to its new spot. */
const SETTLE_MS = 600;
const MOVE_MS = 280;

function savedSort(): TodoSort {
  const v = window.localStorage.getItem(SORT_KEY);
  return TODO_SORTS.includes(v as TodoSort) ? (v as TodoSort) : 'oldest';
}

/** Where an id from search or a link points: a To Do file, or a folder. */
function locate(tree: Folder[], loose: List[], id: string | undefined): Selection | null {
  if (!id) return null;
  if (tree.some((f) => f.lists.some((l) => l.id === id)) || loose.some((l) => l.id === id)) return { kind: 'list', id };
  if (tree.some((f) => f.id === id)) return { kind: 'folder', id };
  return null;
}

/**
 * To Do: folders on the left, each holding To Do files; the chosen file (or
 * folder) on the right, laid out like Notes. All of it is notes under the hood
 * (see main/notes/todos.ts).
 */
export function TodoView({ initialId }: { initialId?: string }): React.JSX.Element {
  const n = STRINGS.workspace.notes;
  const { data, reload } = useDataSync<Folder[]>(['note'], () => window.apollo.call('todos.tree', {}), [], 'todos.tree');
  const tree = data ?? [];
  // To Do files that are in no folder.
  const { data: looseData, reload: reloadLoose } = useDataSync<List[]>(['note'], () => window.apollo.call('todos.loose', {}), [], 'todos.loose');
  const loose = looseData ?? [];
  const reloadAll = (): void => {
    reload();
    reloadLoose();
  };
  const [picked, setPicked] = useState<Selection | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [showTrash, setShowTrash] = useState(false);
  // A To Do file just made: its title is ready to type over.
  const [fresh, setFresh] = useState<string | null>(null);
  const clearFresh = (): void => setFresh(null);
  const [failed, setFailed] = useState(false);
  const [toast, setToast] = useState<{ undoTokens: string[]; restore: Selection | null; message?: string } | null>(null);
  // Select mode: tick several To Do files, then delete them together.
  const [selecting, setSelecting] = useState(false);
  const [ticked, setTicked] = useState<Set<string>>(() => new Set());

  // Search: folders whose name has the words, and files whose name or to-dos have them.
  const [query, setQuery] = useState('');
  const [searched, setSearched] = useState<{ word: string; hits: Map<string, string> }>({ word: '', hits: new Map() });
  const word = query.trim();
  useEffect(() => {
    let stale = false;
    const h = setTimeout(() => {
      if (!word) { setSearched({ word: '', hits: new Map() }); return; }
      void window.apollo
        .call('notes.find', { query: word, limit: 50, todoOnly: true })
        .then((hits) => { if (!stale) setSearched({ word, hits: new Map(hits.map((x) => [x.id, x.snippet])) }); })
        .catch(() => { if (!stale) setSearched({ word, hits: new Map() }); });
    }, 150);
    return () => {
      stale = true; // an answer for older text must not replace a newer one
      clearTimeout(h);
    };
  }, [word]);
  // The list follows the answer that has arrived, not the text just typed, so it does not flash while waiting.
  const filterWord = word ? searched.word : '';
  const found = searched.hits;
  const lc = filterWord.toLowerCase();
  const visible: Folder[] = !filterWord
    ? tree
    : tree
        .map((f) => (f.title.toLowerCase().includes(lc) ? f : { ...f, lists: f.lists.filter((l) => found.has(l.id) || l.title.toLowerCase().includes(lc)) }))
        .filter((f) => f.title.toLowerCase().includes(lc) || f.lists.length > 0);
  const visibleLoose = !filterWord ? loose : loose.filter((l) => found.has(l.id) || l.title.toLowerCase().includes(lc));

  // Something is always open when there is something to open.
  const fallback: Selection | null = tree[0]
    ? tree[0].lists[0] ? { kind: 'list', id: tree[0].lists[0].id } : { kind: 'folder', id: tree[0].id }
    : loose[0] ? { kind: 'list', id: loose[0].id } : null;
  const sel = locate(tree, loose, picked?.id) ?? locate(tree, loose, initialId) ?? fallback;
  const selFolder = sel ? tree.find((f) => (sel.kind === 'folder' ? f.id === sel.id : f.lists.some((l) => l.id === sel.id))) ?? null : null;
  const selList = sel?.kind === 'list' ? selFolder?.lists.find((l) => l.id === sel.id) ?? loose.find((l) => l.id === sel.id) ?? null : null;

  const isOpen = (id: string): boolean => Boolean(word) || !collapsed.has(id);
  const toggle = (id: string): void =>
    setCollapsed((c) => {
      const next = new Set(c);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const createFolder = (name: string): void => {
    setFailed(false);
    void window.apollo
      .call('todos.createFolder', { name })
      .then(({ id }) => {
        setPicked({ kind: 'folder', id });
        reloadAll();
      })
      // Say so rather than leave the menu looking dead.
      .catch(() => setFailed(true));
  };
  // Made at once, like a note, and named afterwards in its own title; it opens with the title selected.
  const createList = (folderId: string | null): void => {
    setFailed(false);
    void window.apollo
      .call('todos.createList', { folderId, name: n.untitled })
      .then(({ id }) => {
        setQuery('');
        if (folderId) setCollapsed((c) => { const next = new Set(c); next.delete(folderId); return next; });
        setPicked({ kind: 'list', id });
        setFresh(id);
        reloadAll();
      })
      .catch(() => setFailed(true));
  };
  const deleteFolder = (id: string): void => {
    void window.apollo.call('folders.delete', { id }).then(({ undoToken }) => {
      setToast({ undoTokens: [undoToken], restore: { kind: 'folder', id } });
      reloadAll();
    }).catch(() => setFailed(true));
  };
  const deleteList = (id: string): void => {
    void window.apollo.call('notes.delete', { id }).then(({ undoToken }) => {
      setToast({ undoTokens: [undoToken], restore: { kind: 'list', id }, message: n.todoListDeleted });
      reloadAll();
    }).catch(() => setFailed(true));
  };
  const stopSelecting = (): void => {
    setSelecting(false);
    setTicked(new Set());
  };
  const tick = (id: string): void =>
    setTicked((t) => {
      const next = new Set(t);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  // Every ticked file goes to the Trash at once; one Undo brings them all back.
  const deleteTicked = (): void => {
    const ids = [...ticked];
    if (ids.length === 0) return;
    void Promise.allSettled(ids.map((id) => window.apollo.call('notes.delete', { id }))).then((results) => {
      // Whatever did go to the Trash can still be undone, even when one failed.
      const tokens = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value.undoToken] : []));
      if (tokens.length > 0) setToast({ restore: null, undoTokens: tokens, message: n.todoListsDeleted(tokens.length) });
      if (tokens.length < ids.length) setFailed(true);
      if (sel?.kind === 'list' && ticked.has(sel.id)) setPicked(null);
      stopSelecting();
      reloadAll();
    });
  };

  if (showTrash) return <TrashPane todo onClose={() => { setShowTrash(false); reloadAll(); }} />;

  return (
    <div style={{ display: 'flex', height: '100%' }}>
      <aside style={{ width: 280, flexShrink: 0, borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: 'var(--sp-3)', minHeight: ui.paneHeadHeight, borderBottom: '1px solid var(--border)' }}>
          {/* The search box, and one "+" that offers a To Do or a folder. */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={n.todoSearchPlaceholder}
              aria-label={n.todoSearchPlaceholder}
              style={{ ...ui.paneSearchInput, flex: 1, minWidth: 0 }}
            />
            <AddMenu
              actions={[
                { key: 'todo', label: n.todoNewList, icon: 'checklist', onPick: () => createList(null) },
                { key: 'folder', label: n.newFolder, icon: 'folder', onPick: () => undefined },
              ]}
              folder={{ label: n.newFolder, presets: n.todoPresets, existing: tree.map((f) => f.title), addLabel: n.folderAdd, onCreate: createFolder }}
            />
          </div>
          {failed ? <div role="alert" style={{ marginTop: 'var(--sp-2)', fontSize: 'var(--fs-caption)', color: 'var(--danger)' }}>{n.todoCreateFailed}</div> : null}
        </div>
        <div style={{ flex: 1, overflow: 'auto', padding: 'var(--sp-2)' }}>
          {tree.length === 0 && loose.length === 0 ? (
            data !== null && looseData !== null ? <EmptyState text={n.todoNoFolders} /> : null
          ) : visible.length === 0 && visibleLoose.length === 0 ? (
            <EmptyState text={STRINGS.workspace.omni.empty} />
          ) : (
            <>
            {visible.map((f) => {
              const open = isOpen(f.id);
              const row: NoteListItem = { id: f.id, title: f.title, snippet: n.todoListCount(f.lists.length), pinned: false, updatedAt: 0 };
              return (
                <div key={f.id}>
                  <NoteRow
                    note={row}
                    active={sel?.kind === 'folder' && sel.id === f.id}
                    leading={<FolderMark open={open} />}
                    onClick={() => {
                      setPicked({ kind: 'folder', id: f.id });
                      toggle(f.id);
                    }}
                    onDelete={() => deleteFolder(f.id)}
                    highlight={word}
                    trailing={{
                      label: n.newTodoIn(f.title),
                      onPress: () => createList(f.id),
                    }}
                  />
                  <Collapse open={open}>
                    <div style={{ paddingLeft: 'var(--sp-5)' }}>
                      {f.lists.map((l) => {
                        const listRow: NoteListItem = {
                          id: l.id,
                          title: l.title,
                          snippet: word && found.has(l.id) ? (found.get(l.id) ?? '') : n.todoProgress(l.done, l.open + l.done),
                          pinned: false,
                          updatedAt: 0,
                        };
                        return (
                          <NoteRow
                            key={l.id}
                            note={listRow}
                            active={!selecting && sel?.kind === 'list' && sel.id === l.id}
                            onClick={() => (selecting ? tick(l.id) : setPicked({ kind: 'list', id: l.id }))}
                            onDelete={() => deleteList(l.id)}
                            selecting={selecting ? { checked: ticked.has(l.id) } : undefined}
                            highlight={word}
                          />
                        );
                      })}
                    </div>
                  </Collapse>
                </div>
              );
            })}
            {visibleLoose.map((l) => (
              <NoteRow
                key={l.id}
                note={{ id: l.id, title: l.title, snippet: word && found.has(l.id) ? (found.get(l.id) ?? '') : n.todoProgress(l.done, l.open + l.done), pinned: false, updatedAt: 0 }}
                active={!selecting && sel?.kind === 'list' && sel.id === l.id}
                onClick={() => (selecting ? tick(l.id) : setPicked({ kind: 'list', id: l.id }))}
                onDelete={() => deleteList(l.id)}
                selecting={selecting ? { checked: ticked.has(l.id) } : undefined}
                highlight={word}
              />
            ))}
            </>
          )}
        </div>
        {selecting ? (
          <div style={{ padding: 'var(--sp-2)', minHeight: ui.paneFootHeight, borderTop: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
            <span aria-live="polite" style={{ flex: 1, minWidth: 0, fontSize: 'var(--fs-caption)', color: 'var(--text-2)', paddingLeft: 'var(--sp-2)' }}>{n.selectedCount(ticked.size)}</span>
            <button type="button" onClick={deleteTicked} disabled={ticked.size === 0} style={{ ...footBtn, background: 'var(--danger-fill)', color: '#fff', opacity: ticked.size === 0 ? 0.5 : 1, cursor: ticked.size === 0 ? 'default' : 'pointer' }}>
              <Icon name="trash" size={14} />
              {n.delete}
            </button>
            <button type="button" onClick={stopSelecting} style={footBtn}>{n.selectDone}</button>
          </div>
        ) : (
          <div style={{ padding: 'var(--sp-2)', minHeight: ui.paneFootHeight, borderTop: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 'var(--sp-1)' }}>
            <button onClick={() => setShowTrash(true)} style={trashBtn}>
              <Icon name="trash" size={15} />
              {n.trash}
            </button>
            <span style={{ flex: 1 }} />
            <button type="button" onClick={() => setSelecting(true)} disabled={!tree.some((f) => f.lists.length > 0) && loose.length === 0} style={footBtn}>{n.select}</button>
          </div>
        )}
      </aside>

      <main style={{ flex: 1, position: 'relative', minWidth: 0 }}>
        {selList ? (
          <ListPane key={selList.id} list={selList} folderTitle={selFolder?.title ?? null} highlight={word} onChanged={reloadAll} editTitle={fresh === selList.id} onTitleEditing={clearFresh} />
        ) : selFolder ? (
          <FolderPane key={selFolder.id} folder={selFolder} onChanged={reload} onOpen={(id) => setPicked({ kind: 'list', id })} />
        ) : (
          <div style={{ display: 'flex', height: '100%', alignItems: 'center', justifyContent: 'center', color: 'var(--text-3)' }}>{n.todoNoFolders}</div>
        )}
      </main>

      {toast ? (
        <UndoToast
          message={toast.message}
          onUndo={() => {
            void Promise.all(toast.undoTokens.map((undoToken) => window.apollo.call('undo.apply', { undoToken }))).then(() => {
              if (toast.restore) setPicked(toast.restore);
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

/** A folder: its name and the To Do files in it. */
function FolderPane({ folder, onChanged, onOpen }: { folder: Folder; onChanged: () => void; onOpen: (id: string) => void }): React.JSX.Element {
  const n = STRINGS.workspace.notes;
  const [title, setTitle] = useState(folder.title);
  const titleRef = useRef<HTMLInputElement>(null);
  const save = (): void => {
    const next = title.trim();
    if (!next) { setTitle(folder.title); return; }
    if (next !== folder.title) void window.apollo.call('todos.renameFolder', { id: folder.id, name: next }).then(onChanged).catch(() => setTitle(folder.title));
  };
  return (
    <div className="apollo-view" style={{ height: '100%', overflow: 'auto' }}>
      <div style={{ maxWidth: 640, margin: '0 auto', padding: 'var(--sp-5) var(--sp-4)' }}>
        <input
          ref={titleRef}
          value={title}
          maxLength={60}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => { if (e.key === 'Enter') titleRef.current?.blur(); }}
          aria-label={n.todoFolderName}
          style={titleInput}
        />
        <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-3)', margin: 'var(--sp-1) 0 var(--sp-4)' }}>{n.todoListCount(folder.lists.length)}</div>
        {folder.lists.length === 0 ? <EmptyState text={n.todoNoLists} /> : null}
        {folder.lists.map((l: List) => (
          <button key={l.id} type="button" onClick={() => onOpen(l.id)} style={listCard}>
            <span style={{ fontWeight: 500 }}>{l.title}</span>
            <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-3)' }}>{n.todoProgress(l.done, l.open + l.done)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** One To Do file: its name, a box to add to-dos, a sort choice, and the to-dos. */
function ListPane({ list, folderTitle, highlight, onChanged, editTitle, onTitleEditing }: { list: List; folderTitle: string | null; highlight: string; onChanged: () => void; editTitle: boolean; onTitleEditing: () => void }): React.JSX.Element {
  const n = STRINGS.workspace.notes;
  const { data, reload } = useDataSync<TodoItem[]>(['note'], () => window.apollo.call('todos.items', { listId: list.id }), [list.id], 'todos.items');
  const items = data ?? [];
  const [title, setTitle] = useState(list.title);
  const [text, setText] = useState('');
  // The priority and due date a new to-do is added with; they clear once it is added.
  const [newPriority, setNewPriority] = useState<TodoPriority | null>(null);
  const [newDue, setNewDue] = useState<string | null>(null);
  const settings = useSettings();
  const sundayFirst = settings?.profile.weekStart === 'sunday';
  const [sort, setSort] = useState<TodoSort>(savedSort);
  const [open, setOpen] = useState<number | null>(null);
  const [toast, setToast] = useState<{ undoToken: string; message: string } | null>(null);
  // Select mode: tick several to-dos, then delete them together.
  const [selecting, setSelecting] = useState(false);
  // Ticks are kept by place and words, so a to-do that moved or changed under the list (a chat action, say) is not deleted by mistake.
  const [ticked, setTicked] = useState<Set<string>>(() => new Set());
  const tickKey = (i: TodoItem): string => `${i.index}\u0000${i.text}`;
  const titleRef = useRef<HTMLInputElement>(null);

  // A file just made opens with its title selected, so typing names it.
  useEffect(() => {
    if (!editTitle) return;
    titleRef.current?.focus();
    titleRef.current?.select();
    onTitleEditing();
  }, [editTitle, onTitleEditing]);

  const both = (): void => {
    reload();
    onChanged();
  };
  const saveTitle = (): void => {
    const next = title.trim();
    if (!next) { setTitle(list.title); return; }
    if (next !== list.title) void window.apollo.call('todos.renameList', { id: list.id, name: next }).then(onChanged).catch(() => setTitle(list.title));
  };
  const add = (): void => {
    const value = text.trim();
    if (!value) return;
    setText('');
    const details = { ...(newPriority ? { priority: newPriority } : {}), ...(newDue ? { due: newDue } : {}) };
    setNewPriority(null);
    setNewDue(null);
    void window.apollo.call('todos.addItem', { listId: list.id, text: value, ...details }).then(both).catch(both);
  };
  // A tick shows the moment it is pressed. Its mark holds while the save is out, and after
  // that only until the list is read again, so the saved list then takes over (and a change
  // made elsewhere is never hidden for long). Each mark settles on its own, so ticking
  // several quickly never shows an earlier one flip back.
  const [marks, setMarks] = useState<Map<string, { checked: boolean; press: number; until: TodoItem[] | null | 'saving' }>>(() => new Map());
  const presses = useRef(0);
  const dataRef = useRef(data);
  useEffect(() => {
    dataRef.current = data;
  });
  const checkedOf = (i: TodoItem): boolean => {
    const m = marks.get(tickKey(i));
    return m && (m.until === 'saving' || m.until === data) ? m.checked : i.checked;
  };
  // A ticked to-do keeps its place for a moment (sorted by what it was before the press),
  // then every waiting one slides at once to where it now belongs: done ones to the bottom.
  const [held, setHeld] = useState<Map<string, boolean>>(() => new Map());
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (holdTimer.current) clearTimeout(holdTimer.current); }, []);
  const toggle = (i: TodoItem): void => {
    const key = tickKey(i);
    const next = !checkedOf(i);
    presses.current += 1;
    const press = presses.current;
    setMarks((m) => new Map(m).set(key, { checked: next, press, until: 'saving' }));
    setHeld((h) => (h.has(key) ? h : new Map(h).set(key, !next)));
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = setTimeout(() => {
      holdTimer.current = null;
      measureRows();
      setHeld(new Map());
    }, SETTLE_MS);
    const settle = (ok: boolean): void => {
      setMarks((m) => {
        const cur = m.get(key);
        if (!cur || cur.press !== press) return m; // pressed again meanwhile: the later press owns it
        const out = new Map(m);
        if (ok) out.set(key, { checked: next, press, until: dataRef.current });
        else out.delete(key); // refused: show what is saved
        return out;
      });
      both();
    };
    void window.apollo
      .call('todos.setItem', { listId: list.id, index: i.index, checked: next })
      .then(() => settle(true), () => settle(false));
  };
  const remove = (i: TodoItem): void => {
    setOpen(null);
    void window.apollo
      .call('todos.removeItem', { listId: list.id, index: i.index })
      .then(({ undoToken }) => setToast({ undoToken, message: n.todoRemovedOne }))
      .then(both)
      .catch(both);
  };
  const stopSelecting = (): void => {
    setSelecting(false);
    setTicked(new Set());
  };
  const tick = (item: TodoItem): void =>
    setTicked((t) => {
      const key = tickKey(item);
      const next = new Set(t);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const tickedItems = items.filter((i) => ticked.has(tickKey(i)));
  const removeTicked = (): void => {
    const indices = tickedItems.map((i) => i.index);
    if (indices.length === 0) return;
    setOpen(null);
    void window.apollo
      .call('todos.removeItems', { listId: list.id, indices })
      .then(({ undoToken }) => setToast({ undoToken, message: indices.length === 1 ? n.todoRemovedOne : n.todoRemovedMany(indices.length) }))
      .then(stopSelecting)
      .then(both)
      .catch(both);
  };
  const pickSort = (next: TodoSort): void => {
    measureRows();
    setSort(next);
    window.localStorage.setItem(SORT_KEY, next);
  };

  const byIndex = new Map(items.map((i) => [i.index, i]));
  const shown = sortTodos(items.map((i) => ({ ...i, checked: held.get(tickKey(i)) ?? checkedOf(i) })), sort).flatMap((s) => byIndex.get(s.index) ?? []);

  // Rows slide to a new order instead of jumping: where each row was is measured just
  // before the order changes, and after the change each one glides from there.
  const listRef = useRef<HTMLDivElement>(null);
  const rowsBefore = useRef<Map<string, number> | null>(null);
  const measureRows = (): void => {
    const tops = new Map<string, number>();
    listRef.current?.querySelectorAll<HTMLElement>('[data-row]').forEach((r) => tops.set(r.dataset['row'] ?? '', r.getBoundingClientRect().top));
    rowsBefore.current = tops;
  };
  const order = shown.map((i) => i.index).join(',');
  useLayoutEffect(() => {
    const was = rowsBefore.current;
    const box = listRef.current;
    if (!was || !box || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    box.querySelectorAll<HTMLElement>('[data-row]').forEach((r) => {
      const from = was.get(r.dataset['row'] ?? '');
      if (from === undefined) return;
      const dy = from - r.getBoundingClientRect().top;
      if (Math.abs(dy) < 1) return;
      // A row moving past others goes over them, not under.
      const far = Math.abs(dy) > r.offsetHeight;
      if (far) r.style.zIndex = '1';
      const move = r.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: MOVE_MS, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
      if (far) move.onfinish = move.oncancel = () => { r.style.zIndex = ''; };
    });
  }, [order]);
  // A measurement is for the very next order change only; one that changed nothing is dropped.
  useLayoutEffect(() => {
    rowsBefore.current = null;
  });
  const sortLabel: Record<TodoSort, string> = { oldest: n.todoSortOldest, newest: n.todoSortNewest, priority: n.todoSortPriority, due: n.todoSortDue };

  return (
    <div className="apollo-view" style={{ height: '100%', overflow: 'auto' }}>
      <div style={{ maxWidth: 640, margin: '0 auto', padding: 'var(--sp-5) var(--sp-4)' }}>
        {folderTitle ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 'var(--fs-caption)', color: 'var(--text-3)', marginBottom: 2 }}>
            <Icon name="folder" size={12} />
            {folderTitle}
          </div>
        ) : null}
        <input
          ref={titleRef}
          value={title}
          maxLength={60}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={saveTitle}
          onKeyDown={(e) => { if (e.key === 'Enter') titleRef.current?.blur(); }}
          aria-label={n.todoListName}
          style={titleInput}
        />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--sp-3)', margin: 'var(--sp-1) 0 var(--sp-4)' }}>
          <span aria-live="polite" style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-3)' }}>
            {selecting ? n.selectedCount(tickedItems.length) : n.todoProgress(items.filter(checkedOf).length, items.length)}
          </span>
          {selecting ? (
            <span style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
              <button type="button" onClick={removeTicked} disabled={tickedItems.length === 0} style={{ ...footBtn, background: 'var(--danger-fill)', color: '#fff', opacity: tickedItems.length === 0 ? 0.5 : 1, cursor: tickedItems.length === 0 ? 'default' : 'pointer' }}>
                <Icon name="trash" size={14} />
                {n.delete}
              </button>
              <button type="button" onClick={stopSelecting} style={footBtn}>{n.selectDone}</button>
            </span>
          ) : (
          <span style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
          {items.length > 0 ? <button type="button" onClick={() => setSelecting(true)} style={footBtn}>{n.select}</button> : null}
          <Select
            variant="pill"
            align="center"
            value={sort}
            onChange={pickSort}
            ariaLabel={n.todoSort}
            title={n.todoSort}
            options={TODO_SORTS.map((s) => ({ value: s, label: sortLabel[s] }))}
          />
          </span>
          )}
        </div>

        {/* One card for adding: the words first, then the priority and due date, then Add. */}
        <div className="apollo-compose" style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius-card)', background: 'var(--surface)', marginBottom: 'var(--sp-4)' }}>
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
            placeholder={n.todoAdd}
            aria-label={n.todoAdd}
            style={{ ...ui.field, border: 'none', outline: 'none', backgroundColor: 'transparent', boxShadow: 'none', borderRadius: 'var(--radius-card) var(--radius-card) 0 0', padding: 'var(--sp-3) var(--sp-4)', fontSize: 'var(--fs-body)' }}
          />
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 'var(--sp-3)', padding: 'var(--sp-2) var(--sp-3) var(--sp-3) var(--sp-4)' }}>
            <PriorityPicker value={newPriority} onChange={setNewPriority} />
            <InfoTip text={n.todoPriorityInfo} align="start" />
            <DateButton compact value={newDue} placeholder={n.todoDue} clearLabel={n.todoClearDate} sundayFirst={sundayFirst} minDate={todayIso()} onChange={setNewDue} />
            <div style={{ flex: 1 }} />
            <button type="button" onClick={add} disabled={!text.trim()} style={{ ...ui.softBtn, height: 30, padding: '0 var(--sp-4)', opacity: text.trim() ? 1 : 0.5, cursor: text.trim() ? 'pointer' : 'default' }}>
              {n.folderAdd}
            </button>
          </div>
        </div>

        {data !== null && items.length === 0 ? <EmptyState text={n.todoEmpty} /> : null}
        <div ref={listRef}>
        {shown.map((i) => (
          <div key={i.index} data-row={i.index} style={{ position: 'relative', background: 'var(--bg)' }}>
          <TodoRow
            item={{ ...i, checked: checkedOf(i) }}
            highlight={highlight}
            open={open === i.index}
            onToggle={() => toggle(i)}
            onRemove={() => remove(i)}
            selecting={selecting ? { checked: ticked.has(tickKey(i)), onTick: () => tick(i) } : undefined}
            onOpen={() => setOpen((o) => (o === i.index ? null : i.index))}
            onClose={() => setOpen(null)}
            onUpdate={(patch) => window.apollo.call('todos.updateItem', { listId: list.id, index: i.index, ...patch }).then(() => { both(); return true; }).catch(() => false)}
          />
          </div>
        ))}
        </div>
      </div>
      {toast ? (
        <UndoToast
          message={toast.message}
          onUndo={() => {
            void window.apollo.call('undo.apply', { undoToken: toast.undoToken }).then(() => {
              setToast(null);
              both();
            });
          }}
          onExpire={() => setToast(null)}
        />
      ) : null}
    </div>
  );
}

type Patch = { text?: string; priority?: TodoPriority | null; start?: string | null; due?: string | null };

function TodoRow({
  item,
  highlight,
  open,
  onToggle,
  onRemove,
  onOpen,
  onClose,
  onUpdate,
  selecting,
}: {
  item: TodoItem;
  /** In select mode the round check ticks the row for deleting, and the row's own buttons go away. */
  selecting?: { checked: boolean; onTick: () => void };
  highlight: string;
  open: boolean;
  onToggle: () => void;
  onRemove: () => void;
  onOpen: () => void;
  onClose: () => void;
  onUpdate: (patch: Patch) => Promise<boolean>;
}): React.JSX.Element {
  const n = STRINGS.workspace.notes;
  const dates = datesLabel(item);
  const late = isOverdue(item);
  return (
    <div style={{ position: 'relative', borderBottom: '1px solid var(--border)' }}>
      <label style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--sp-3)', padding: 'var(--sp-2) var(--sp-3)', cursor: 'pointer' }}>
        <RoundCheck checked={selecting ? selecting.checked : item.checked} onChange={selecting ? selecting.onTick : onToggle} ariaLabel={item.text} />
        <span style={{ flex: 1, minWidth: 0 }}>
          {/* A done to-do gets a line through it, and then sinks below the open ones. */}
          <span style={{ display: 'block', fontSize: 'var(--fs-body)', color: item.checked ? 'var(--text-3)' : 'var(--text-1)', textDecoration: item.checked ? 'line-through' : 'none', overflowWrap: 'anywhere', transition: 'color 160ms ease' }}>
            <Highlight text={item.text} query={highlight} />
          </span>
          {item.priority || dates ? (
            <span style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-2)', marginTop: 2, fontSize: 'var(--fs-caption)' }}>
              {item.priority ? <PriorityChip priority={item.priority} /> : null}
              {dates ? <span style={{ color: late ? 'var(--danger)' : 'var(--text-2)' }}>{late ? `${n.todoOverdue} · ${dates}` : dates}</span> : null}
            </span>
          ) : null}
        </span>
        {selecting ? null : (<>
        <button
          type="button"
          aria-label={n.todoDetails}
          title={n.todoDetails}
          aria-expanded={open}
          onClick={(e) => { e.preventDefault(); onOpen(); }}
          style={{ ...rowIcon, color: open ? 'var(--accent-text)' : 'var(--text-3)' }}
        >
          <Icon name="edit" size={13} />
        </button>
        <button type="button" aria-label={n.todoRemove} title={n.todoRemove} onClick={(e) => { e.preventDefault(); onRemove(); }} style={rowIcon}>
          <Icon name="close" size={13} />
        </button>
        </>)}
      </label>
      {open && !selecting ? <DetailsCard item={item} onUpdate={onUpdate} onClose={onClose} /> : null}
    </div>
  );
}

/** Priority and dates of one to-do. Each change is saved as it is made. */
function DetailsCard({ item, onUpdate, onClose }: { item: TodoItem; onUpdate: (patch: Patch) => Promise<boolean>; onClose: () => void }): React.JSX.Element {
  const n = STRINGS.workspace.notes;
  const [bad, setBad] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const cancelled = useRef(false);

  useEffect(() => {
    const away = (e: MouseEvent): void => {
      if (rootRef.current && !rootRef.current.parentElement?.contains(e.target as Node)) onClose();
    };
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        cancelled.current = true; // Escape drops an unsaved edit; leaving any other way saves it
        onClose();
      }
    };
    window.addEventListener('mousedown', away);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('mousedown', away);
      window.removeEventListener('keydown', key);
    };
  }, [onClose]);

  const change = (patch: Patch): void => {
    void onUpdate(patch).then((ok) => setBad(!ok));
  };
  const settings = useSettings();
  const sundayFirst = settings?.profile.weekStart === 'sunday';

  return (
    <div ref={rootRef} role="dialog" aria-label={n.todoDetails} className="apollo-pop" style={detailsCard}>
      <div style={detailsLabel}>{n.todoText}</div>
      <TextEdit key={item.text} value={item.text} label={n.todoText} onSave={(text) => change({ text })} isCancelled={() => cancelled.current} />
      <div style={{ ...detailsLabel, marginTop: 'var(--sp-3)' }}>{n.todoPriority}</div>
      <PriorityPicker value={item.priority} onChange={(priority) => change({ priority })} />
      <div style={{ marginTop: 'var(--sp-3)' }}>
        <div style={detailsLabel}>{n.todoDue}</div>
        <DateButton compact value={item.due} placeholder={n.todoNoDate} clearLabel={n.todoClearDate} sundayFirst={sundayFirst} onChange={(due) => change({ due, ...(due && item.start && item.start > due ? { start: null } : {}) })} />
      </div>
      {bad ? <div role="alert" style={{ marginTop: 'var(--sp-2)', fontSize: 'var(--fs-caption)', color: 'var(--danger)' }}>{n.todoBadDates}</div> : null}
    </div>
  );
}

/** The words of a to-do. Saved on Enter or when the field is left; an empty field goes back to what it was. */
function TextEdit({ value, label, onSave, isCancelled }: { value: string; label: string; onSave: (text: string) => void; isCancelled: () => boolean }): React.JSX.Element {
  const [draft, setDraft] = useState(value);
  // What the latest draft and the last saved words are, for the save that happens when the card is put away.
  const latest = useRef({ draft: value, saved: value, onSave, isCancelled });
  useEffect(() => {
    latest.current.draft = draft;
    latest.current.onSave = onSave;
    latest.current.isCancelled = isCancelled;
  });
  const commit = (): void => {
    const text = draft.trim();
    if (!text) setDraft(value);
    else if (text !== latest.current.saved) {
      latest.current.saved = text;
      onSave(text);
    }
  };
  // Pressing elsewhere closes the card before the field loses focus, so what was typed is saved on the way out.
  useEffect(() => {
    const ref = latest.current;
    return () => {
      const text = ref.draft.trim();
      if (text && text !== ref.saved && !ref.isCancelled()) {
        ref.saved = text;
        ref.onSave(text);
      }
    };
  }, []);
  return (
    <input
      value={draft}
      aria-label={label}
      maxLength={500}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }}
      style={textEditInput}
    />
  );
}

const textEditInput: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box', height: 32, padding: '0 var(--sp-3)', borderRadius: 'var(--radius-ctl)',
  borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--border)', background: 'var(--surface-2)', color: 'var(--text-1)',
  fontFamily: 'var(--font-sans)', fontSize: 'var(--fs-body)', outline: 'none',
};
const trashBtn: React.CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 'var(--sp-2)', padding: 'var(--sp-2) var(--sp-3)',
  borderRadius: 999, border: 'none', background: 'transparent', color: 'var(--text-2)',
  cursor: 'pointer', fontSize: 'var(--fs-body)', fontFamily: 'var(--font-sans)',
};
const footBtn: React.CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 6, height: 28, padding: '0 var(--sp-3)', borderRadius: 999, borderWidth: 0, borderStyle: 'solid', borderColor: 'transparent',
  background: 'var(--surface-2)', color: 'var(--text-1)', fontSize: 'var(--fs-caption)', cursor: 'pointer',
};
const titleInput: React.CSSProperties = {
  width: '100%', border: 'none', outline: 'none', background: 'transparent', color: 'var(--text-1)',
  fontFamily: 'var(--font-sans)', fontSize: 'var(--fs-display)', fontWeight: 700, padding: 0,
};
const listCard: React.CSSProperties = {
  ...ui.secondaryBtn, width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
  textAlign: 'left', marginBottom: 'var(--sp-2)', padding: 'var(--sp-3) var(--sp-4)',
};
const rowIcon: React.CSSProperties = {
  width: 24, height: 24, padding: 0, border: 'none', borderRadius: '50%', background: 'transparent', color: 'var(--text-3)',
  cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
};
const detailsCard: React.CSSProperties = {
  position: 'absolute', right: 'var(--sp-3)', top: 'calc(100% - 4px)', transformOrigin: 'top right', zIndex: 30, width: 260,
  padding: 'var(--sp-3)', borderRadius: 'var(--radius-card)', background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-card)',
};
const detailsLabel: React.CSSProperties = { fontSize: 'var(--fs-caption)', color: 'var(--text-2)', marginBottom: 'var(--sp-1)' };
