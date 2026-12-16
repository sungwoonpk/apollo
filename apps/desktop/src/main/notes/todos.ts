import { readChecklistFromDoc, removeChecklistItemAt, setChecklistItemChecked, setChecklistItemDetails, splitTitle, joinTitle, EMPTY_DOC, type NoteDoc, type TodoPriority } from '@apollo/shared';
import { TODO_LIST_TAG, type NotesRepo } from '../db/repos/notes';
import { appendChecklistItem, findListNote } from './listNote';
import { childRows, createFolder as createFolderOf, createTodoList, folderRows, looseTodoLists, renameNote, titleOf } from './folders';

/**
 * The To Do page: folders, and inside each folder To Do "files" (lists) that
 * hold the to-dos. There is no data of its own. A folder and a file are notes
 * under the hood (the Notes list leaves them out), a name is the note's title
 * and the to-dos are the file's checklist items. So voice, Quick Capture,
 * search and recall see them like any other note, and nothing can drift apart.
 * A to-do is found by its file and its place among the file's items.
 */
export interface TodoList {
  id: string;
  title: string;
  open: number;
  done: number;
}

export interface TodoFolder {
  id: string;
  title: string;
  open: number;
  done: number;
  lists: TodoList[];
}

export interface TodoEntry {
  index: number;
  text: string;
  checked: boolean;
  priority: TodoPriority | null;
  /** YYYY-MM-DD, or null. */
  start: string | null;
  due: string | null;
}

function itemsOf(notes: NotesRepo, listId: string): TodoEntry[] | null {
  const row = notes.get(listId);
  if (!row || row.deletedAt || !row.tags.includes(TODO_LIST_TAG)) return null;
  const doc = notes.getDoc(listId);
  if (!doc) return null;
  return readChecklistFromDoc(doc).map((i, index) => ({ index, text: i.text, checked: i.checked, priority: i.priority ?? null, start: i.start ?? null, due: i.due ?? null }));
}

/**
 * Folders from before they held files kept the to-dos themselves. Each such
 * folder gets one file holding them, so nothing is lost and nothing is shown twice.
 */
function moveOldItemsIntoFiles(notes: NotesRepo): void {
  for (const folder of folderRows(notes, 'todo')) {
    const doc = notes.getDoc(folder.id);
    if (!doc || readChecklistFromDoc(doc).length === 0) continue;
    const { body } = splitTitle(doc);
    const list = createTodoList(notes, folder.id, 'To Do');
    const current = notes.getDoc(list.id) ?? EMPTY_DOC;
    notes.saveDoc(list.id, joinTitle(titleOf(notes.get(list.id)!), { type: 'doc', content: [...(splitTitle(current).body.content ?? []), ...(body.content ?? [])] }));
    notes.saveDoc(folder.id, joinTitle(titleOf(notes.get(folder.id)!), EMPTY_DOC));
  }
}

const count = (items: TodoEntry[] | null): { open: number; done: number } => {
  const real = (items ?? []).filter((i) => i.text.trim() !== '');
  return { open: real.filter((i) => !i.checked).length, done: real.filter((i) => i.checked).length };
};

/** Every folder with its files, in the order they were made. */
export function todoTree(notes: NotesRepo): TodoFolder[] {
  findListNote(notes); // adopts an older list note into the Inbox folder
  moveOldItemsIntoFiles(notes);
  return folderRows(notes, 'todo').map((f) => {
    const lists = childRows(notes, f.id)
      .filter((r) => r.tags.includes(TODO_LIST_TAG))
      .map((r) => ({ id: r.id, title: titleOf(r), ...count(itemsOf(notes, r.id)) }));
    return {
      id: f.id,
      title: titleOf(f),
      open: lists.reduce((n, l) => n + l.open, 0),
      done: lists.reduce((n, l) => n + l.done, 0),
      lists,
    };
  });
}

/** To Do files that are in no folder, in the order they were made. */
export function todoLoose(notes: NotesRepo): TodoList[] {
  return looseTodoLists(notes)
    .filter((r) => !r.deletedAt)
    .map((r) => ({ id: r.id, title: titleOf(r), ...count(itemsOf(notes, r.id)) }));
}

/** The to-dos in one file, empty ones left out. Null when the file is gone. */
export function listItems(notes: NotesRepo, listId: string): TodoEntry[] | null {
  const items = itemsOf(notes, listId);
  return items ? items.filter((i) => i.text.trim() !== '') : null;
}

/** Makes a folder, or returns the one that already has that name. */
export function createFolder(notes: NotesRepo, name: string): { id: string } {
  return createFolderOf(notes, 'todo', name);
}

export const renameFolder = renameNote;
export const renameList = renameNote;
export { createTodoList as createList };

/** Adds a to-do at the end of a file, with its priority and due date when given. False when the file is gone. */
export function addItem(notes: NotesRepo, listId: string, text: string, details: { priority?: TodoPriority; due?: string } = {}): boolean {
  if (!itemsOf(notes, listId)) return false;
  appendChecklistItem(notes, text, listId);
  if (details.priority !== undefined || details.due !== undefined) {
    const doc = notes.getDoc(listId);
    const last = doc ? readChecklistFromDoc(doc).length - 1 : -1;
    if (last >= 0) updateItem(notes, listId, last, details);
  }
  return true;
}

/** Checks or unchecks one item. False when the file or the item is gone. */
export function setItemChecked(notes: NotesRepo, listId: string, index: number, checked: boolean): boolean {
  const doc = itemsOf(notes, listId) ? notes.getDoc(listId) : null;
  const next = doc ? setChecklistItemChecked(doc, index, checked) : null;
  return next ? notes.saveDoc(listId, next) !== null : false;
}

/**
 * Sets an item's wording, how important it is and when it is meant to be done. A field given as
 * null is cleared; one left out is kept. A start after the due date is refused.
 * False when the file or the item is gone, or the dates do not fit.
 */
export function updateItem(
  notes: NotesRepo,
  listId: string,
  index: number,
  patch: { text?: string; priority?: TodoPriority | null; start?: string | null; due?: string | null },
): boolean {
  const doc = itemsOf(notes, listId) ? notes.getDoc(listId) : null;
  if (!doc) return false;
  const current = readChecklistFromDoc(doc)[index];
  if (!current) return false;
  const start = patch.start === undefined ? current.start : patch.start;
  const due = patch.due === undefined ? current.due : patch.due;
  if (start && due && start > due) return false;
  const next = setChecklistItemDetails(doc, index, patch);
  return next ? notes.saveDoc(listId, next) !== null : false;
}

export function removeItem(notes: NotesRepo, listId: string, index: number): boolean {
  return removeItems(notes, listId, [index]) !== null;
}

/**
 * Removes several items at once. Returns the file as it was before, for Undo, or
 * null when the file is gone or an index does not match an item.
 */
export function removeItems(notes: NotesRepo, listId: string, indices: number[]): NoteDoc | null {
  const before = itemsOf(notes, listId) ? notes.getDoc(listId) : null;
  if (!before || indices.length === 0) return null;
  // From the last item up, so each index still points at the item it was given for.
  let doc: NoteDoc | null = before;
  for (const index of [...new Set(indices)].sort((a, b) => b - a)) {
    doc = doc ? removeChecklistItemAt(doc, index) : null;
  }
  return doc && notes.saveDoc(listId, doc) !== null ? before : null;
}
