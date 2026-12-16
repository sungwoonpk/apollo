import { deriveTitleSnippet, TODO_FOLDER_TAG, TODO_LIST_TAG, type NotesRepo } from '../db/repos/notes';

export interface NoteFind {
  id: string;
  title: string;
  /** A short piece of the text around the first match. */
  snippet: string;
  /** True for a To Do folder, so the app opens it in To Do rather than Notes. */
  todo: boolean;
}

const SNIPPET_BEFORE = 36;
const SNIPPET_LENGTH = 110;

/**
 * Search by the words the person typed, exactly as typed (case does not matter).
 * Notes and To Do folders are both searched. Unlike memory search there is no
 * guessing at meaning, so everything listed really contains the text.
 */
export function findNotes(notes: NotesRepo, query: string, limit: number, todoOnly = false): NoteFind[] {
  // Runs of spaces and line breaks count as one, as they do in the text being searched.
  const needle = query.replace(/\s+/g, ' ').trim().toLowerCase();
  if (!needle) return [];
  const hits: { find: NoteFind; inTitle: boolean }[] = [];
  for (const row of notes.allFull()) {
    if (todoOnly && !row.tags.includes(TODO_FOLDER_TAG) && !row.tags.includes(TODO_LIST_TAG)) continue;
    const flat = row.content.replace(/\s+/g, ' ').trim();
    const at = flat.toLowerCase().indexOf(needle);
    if (at < 0) continue;
    const title = deriveTitleSnippet(row.content).title;
    const start = Math.max(0, at - SNIPPET_BEFORE);
    const piece = flat.slice(start, start + SNIPPET_LENGTH);
    const snippet = `${start > 0 ? '…' : ''}${piece}${start + SNIPPET_LENGTH < flat.length ? '…' : ''}`;
    hits.push({
      find: { id: row.id, title, snippet, todo: row.tags.includes(TODO_FOLDER_TAG) || row.tags.includes(TODO_LIST_TAG) },
      inTitle: title.toLowerCase().includes(needle),
    });
  }
  // Title matches first; allFull() is already newest first and the sort is stable.
  return hits.sort((a, b) => Number(b.inTitle) - Number(a.inTitle)).slice(0, limit).map((h) => h.find);
}
