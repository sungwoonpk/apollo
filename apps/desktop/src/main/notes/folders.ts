import { joinTitle, splitTitle } from '@apollo/shared';
import { deriveTitleSnippet, folderOf, inFolderTag, NOTES_FOLDER_TAG, TODO_FOLDER_TAG, TODO_LIST_TAG, type NoteRow, type NotesRepo } from '../db/repos/notes';
import { type Repos } from '../db/repos/index';

/**
 * Folders for the Notes page and the To Do page. A folder is a note under the
 * hood (tagged as one), and what is inside it is a note tagged with the
 * folder's id. So search, voice, the Trash and sync treat all of it as notes,
 * and nothing has a table of its own.
 */
export type FolderKind = 'notes' | 'todo';

export const MAX_NAME = 60;
const FOLDER_TAG: Record<FolderKind, string> = { notes: NOTES_FOLDER_TAG, todo: TODO_FOLDER_TAG };

export function titleOf(row: NoteRow): string {
  return deriveTitleSnippet(row.content).title;
}

/** Folders of one kind in the order they were made. */
export function folderRows(notes: NotesRepo, kind: FolderKind): NoteRow[] {
  return notes
    .allFull()
    .filter((r) => r.tags.includes(FOLDER_TAG[kind]))
    .sort((a, b) => a.createdAt - b.createdAt);
}

/** What is inside a folder, in the order it was made. */
export function childRows(notes: NotesRepo, folderId: string): NoteRow[] {
  return notes
    .allFull()
    .filter((r) => folderOf(r.tags) === folderId)
    .sort((a, b) => a.createdAt - b.createdAt);
}

/** Makes a folder, or returns the one that already has that name (case ignored). */
export function createFolder(notes: NotesRepo, kind: FolderKind, name: string): { id: string } {
  const title = name.trim().slice(0, MAX_NAME);
  if (!title) throw new Error('empty folder name');
  const same = folderRows(notes, kind).find((f) => titleOf(f).trim().toLowerCase() === title.toLowerCase());
  if (same) return { id: same.id };
  return { id: notes.save({ content: title, tags: [FOLDER_TAG[kind]] }).id };
}

/** Renames a folder or a To Do file: the name is the title of the note. */
export function renameNote(notes: NotesRepo, id: string, name: string): boolean {
  const title = name.trim().slice(0, MAX_NAME);
  const doc = notes.getDoc(id);
  if (!title || !doc) return false;
  return notes.saveDoc(id, joinTitle(title, splitTitle(doc).body)) !== null;
}

/** To Do files that sit in no folder, in the order they were made. */
export function looseTodoLists(notes: NotesRepo): NoteRow[] {
  return notes
    .allFull()
    .filter((r) => r.tags.includes(TODO_LIST_TAG) && folderOf(r.tags) === null)
    .sort((a, b) => a.createdAt - b.createdAt);
}

/**
 * Makes a To Do file inside a folder, or in no folder when `folderId` is null.
 * A name already used in that place gives back that file.
 */
export function createTodoList(notes: NotesRepo, folderId: string | null, name: string): { id: string } {
  const title = name.trim().slice(0, MAX_NAME);
  if (!title) throw new Error('empty name');
  if (folderId !== null) {
    const folder = notes.get(folderId);
    if (!folder || folder.deletedAt || !folder.tags.includes(TODO_FOLDER_TAG)) throw new Error('folder not found');
  }
  const here = folderId === null ? looseTodoLists(notes) : childRows(notes, folderId).filter((r) => r.tags.includes(TODO_LIST_TAG));
  const same = here.find((r) => titleOf(r).trim().toLowerCase() === title.toLowerCase());
  if (same) return { id: same.id };
  return { id: notes.save({ content: title, tags: folderId === null ? [TODO_LIST_TAG] : [TODO_LIST_TAG, inFolderTag(folderId)] }).id };
}

/** Puts a note into a Notes folder, or out of any (null). False when the note or the folder is gone. */
export function moveNote(notes: NotesRepo, noteId: string, folderId: string | null): boolean {
  const note = notes.get(noteId);
  if (!note || note.deletedAt) return false;
  if (folderId !== null) {
    const folder = notes.get(folderId);
    if (!folder || folder.deletedAt || !folder.tags.includes(NOTES_FOLDER_TAG)) return false;
  }
  const rest = note.tags.filter((t) => folderOf([t]) === null);
  return notes.setTags(noteId, folderId === null ? rest : [...rest, inFolderTag(folderId)]);
}

/** Deletes a folder together with what is inside it (all to the Trash). Returns every id that was deleted. */
export function deleteFolder(repos: Repos, folderId: string): string[] {
  const folder = repos.notes.get(folderId);
  if (!folder || folder.deletedAt) return [];
  const ids = [folderId, ...childRows(repos.notes, folderId).map((r) => r.id)];
  return ids.filter((id) => repos.notes.softDelete(id));
}

/** Notes folders with how many notes each holds. */
export function notesFolders(notes: NotesRepo): Array<{ id: string; title: string; count: number }> {
  const all = notes.allFull();
  return folderRows(notes, 'notes').map((f) => ({
    id: f.id,
    title: titleOf(f),
    count: all.filter((r) => folderOf(r.tags) === f.id).length,
  }));
}
