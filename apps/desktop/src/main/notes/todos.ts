import { deriveTitleSnippet, type NotesRepo } from '../db/repos/notes';
import { appendChecklistItem, LIST_NOTE_TITLE } from './listNote';
import { parseDoc, readChecklistFromDoc, setChecklistItemChecked } from '@apollo/shared';

/**
 * The To Dos view in Notes: every checklist item from every note in one list.
 * There is no data of its own. An item is a checklist item in a note, found by
 * the note and its place among that note's items, so checking one here checks
 * it in the note and the other way round.
 */
export interface TodoItem {
  noteId: string;
  noteTitle: string;
  /** Place among the note's checklist items (empty ones count, so it matches the note). */
  index: number;
  text: string;
  checked: boolean;
}

/** The list note first, then the other notes by when they last changed. */
export function listTodos(notes: NotesRepo): TodoItem[] {
  const rows = notes.allFull();
  const isList = (title: string): boolean => title.trim().toLowerCase() === LIST_NOTE_TITLE.toLowerCase();
  const withTitle = rows.map((r) => ({ row: r, title: deriveTitleSnippet(r.content).title }));
  withTitle.sort((a, b) => Number(isList(b.title)) - Number(isList(a.title)));
  const out: TodoItem[] = [];
  for (const { row, title } of withTitle) {
    readChecklistFromDoc(parseDoc(row.doc, row.content)).forEach((item, index) => {
      if (item.text.trim() !== '') out.push({ noteId: row.id, noteTitle: title, index, text: item.text, checked: item.checked });
    });
  }
  return out;
}

/** Checks or unchecks one item in its note. False when the note or the item is gone. */
export function setTodoChecked(notes: NotesRepo, noteId: string, index: number, checked: boolean): boolean {
  const doc = notes.getDoc(noteId);
  const next = doc ? setChecklistItemChecked(doc, index, checked) : null;
  return next ? notes.saveDoc(noteId, next) !== null : false;
}

/** Adds an item to the list note (created when missing), the same place voice and Quick Capture add to. */
export function addTodo(notes: NotesRepo, text: string): { noteId: string } {
  const r = appendChecklistItem(notes, text);
  return { noteId: r.noteId };
}
