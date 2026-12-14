import { joinTitle, parseDoc, readChecklistFromDoc, removeChecklistItemAt, setChecklistItemChecked, splitTitle } from '@apollo/shared';
import { deriveTitleSnippet, TODO_FOLDER_TAG, type NotesRepo } from '../db/repos/notes';
import { appendChecklistItem, findListNote } from './listNote';

/**
 * The To Do tab: folders of to-dos. There is no data of its own. A folder is a
 * note tagged as one (the Notes list leaves those out), its name is the note's
 * title and its to-dos are the note's checklist items. So voice, Quick Capture,
 * search and recall see them like any other note, and nothing can drift apart.
 * An item is found by its folder and its place among the folder's items.
 */
export interface TodoFolder {
  id: string;
  title: string;
  open: number;
  done: number;
}

export interface TodoEntry {
  index: number;
  text: string;
  checked: boolean;
}

export const MAX_FOLDER_NAME = 60;

function itemsOf(notes: NotesRepo, folderId: string): TodoEntry[] | null {
  const doc = notes.getDoc(folderId);
  if (!doc) return null;
  return readChecklistFromDoc(doc).map((i, index) => ({ index, text: i.text, checked: i.checked }));
}

/** Folders in the order they were made. The older "To-dos" list note counts as one, so it is tagged here. */
export function listFolders(notes: NotesRepo): TodoFolder[] {
  const legacy = findListNote(notes);
  if (legacy && !notes.get(legacy.id)?.tags.includes(TODO_FOLDER_TAG)) notes.setTags(legacy.id, [...(notes.get(legacy.id)?.tags ?? []), TODO_FOLDER_TAG]);
  return notes
    .allFull()
    .filter((r) => r.tags.includes(TODO_FOLDER_TAG))
    .sort((a, b) => a.createdAt - b.createdAt)
    .map((r) => {
      const items = readChecklistFromDoc(parseDoc(r.doc, r.content)).filter((i) => i.text.trim() !== '');
      return { id: r.id, title: deriveTitleSnippet(r.content).title, open: items.filter((i) => !i.checked).length, done: items.filter((i) => i.checked).length };
    });
}

/** The to-dos in one folder, empty ones left out. Null when the folder is gone. */
export function folderItems(notes: NotesRepo, folderId: string): TodoEntry[] | null {
  const items = itemsOf(notes, folderId);
  return items ? items.filter((i) => i.text.trim() !== '') : null;
}

/** Makes a folder, or returns the one that already has that name. */
export function createFolder(notes: NotesRepo, name: string): { id: string } {
  const title = name.trim().slice(0, MAX_FOLDER_NAME);
  if (!title) throw new Error('empty folder name');
  const same = listFolders(notes).find((f) => f.title.trim().toLowerCase() === title.toLowerCase());
  if (same) return { id: same.id };
  return { id: notes.save({ content: title, tags: [TODO_FOLDER_TAG] }).id };
}

export function renameFolder(notes: NotesRepo, folderId: string, name: string): boolean {
  const title = name.trim().slice(0, MAX_FOLDER_NAME);
  const doc = notes.getDoc(folderId);
  if (!title || !doc) return false;
  return notes.saveDoc(folderId, joinTitle(title, splitTitle(doc).body)) !== null;
}

export function addItem(notes: NotesRepo, folderId: string, text: string): boolean {
  if (!notes.getDoc(folderId)) return false;
  appendChecklistItem(notes, text, folderId);
  return true;
}

/** Checks or unchecks one item. False when the folder or the item is gone. */
export function setItemChecked(notes: NotesRepo, folderId: string, index: number, checked: boolean): boolean {
  const doc = notes.getDoc(folderId);
  const next = doc ? setChecklistItemChecked(doc, index, checked) : null;
  return next ? notes.saveDoc(folderId, next) !== null : false;
}

export function removeItem(notes: NotesRepo, folderId: string, index: number): boolean {
  const doc = notes.getDoc(folderId);
  const next = doc ? removeChecklistItemAt(doc, index) : null;
  return next ? notes.saveDoc(folderId, next) !== null : false;
}

