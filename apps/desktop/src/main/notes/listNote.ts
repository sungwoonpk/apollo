import { appendChecklistItemToDoc, EMPTY_DOC, readChecklistFromDoc } from '@apollo/shared';
import { deriveTitleSnippet, folderOf, inFolderTag, NOTES_FOLDER_TAG, TODO_FOLDER_TAG, TODO_LIST_TAG, type NoteRow, type NotesRepo } from '../db/repos/notes';
import { createFolder } from './folders';

/**
 * L2/L4.4: checklists replace the removed To-dos surface. "add X to my list"
 * appends a Markdown task line to a designated list note, creating it if it
 * does not exist. Plain-text task lines are the storage format; 12.5's notes
 * doc migration parses them back into real checklist items, so this stays the
 * single append path for both Quick Capture and the note.appendChecklistItem
 * tool.
 */
export const LIST_NOTE_TITLE = 'To-dos';

/** Markdown task lines, as produced by the 0008 migration and by appends. */
const TASK_LINE = /^\s*-\s*\[([ xX])\]\s*(.*)$/;

export function isTaskLine(line: string): boolean {
  return TASK_LINE.test(line);
}

export function parseTaskLine(line: string): { checked: boolean; text: string } | null {
  const m = TASK_LINE.exec(line);
  return m ? { checked: m[1]!.toLowerCase() === 'x', text: m[2]!.trim() } : null;
}

export function formatTaskLine(text: string, checked = false): string {
  return `- [${checked ? 'x' : ' '}] ${text}`;
}

/** Where "add X to my list" lands when no folder was chosen: the To-dos file in this folder. */
export const INBOX_FOLDER = 'Inbox';

const isListTitle = (r: NoteRow): boolean => deriveTitleSnippet(r.content).title.trim().toLowerCase() === LIST_NOTE_TITLE.toLowerCase();

/** Turns an older list note (a plain note, or a folder from before folders held files) into a To Do file in the Inbox folder. */
function adoptAsList(notes: NotesRepo, row: NoteRow): void {
  const inbox = createFolder(notes, 'todo', INBOX_FOLDER).id;
  const keep = row.tags.filter((t) => t !== TODO_FOLDER_TAG && folderOf([t]) === null);
  notes.setTags(row.id, [...keep, TODO_LIST_TAG, inFolderTag(inbox)]);
}

/** The To Do file that acts as the user's list: the first one titled "To-dos". An older list note is adopted. */
export function findListNote(notes: NotesRepo): { id: string; content: string } | null {
  // allFull, not list: the Notes list leaves out everything that belongs to To Do.
  const all = notes.allFull();
  const tagged = all.find((r) => r.tags.includes(TODO_LIST_TAG) && isListTitle(r));
  if (tagged) return { id: tagged.id, content: tagged.content };
  // A folder made on the To Do page can be named "To-dos" too; it holds files, not items, so it is left alone.
  // Only a folder from before folders held files (items written straight into it) is adopted.
  const holdsItems = (r: NoteRow): boolean => {
    const doc = notes.getDoc(r.id);
    return doc !== null && readChecklistFromDoc(doc).length > 0;
  };
  const older = all.find(
    (r) => isListTitle(r) && !r.tags.includes(TODO_LIST_TAG) && !r.tags.includes(NOTES_FOLDER_TAG) && (!r.tags.includes(TODO_FOLDER_TAG) || holdsItems(r)),
  );
  if (older) {
    adoptAsList(notes, older);
    return { id: older.id, content: older.content };
  }
  return null;
}

/**
 * Appends one checklist item to a To Do file (the To-dos file by default),
 * creating that file when absent. Returns the note id and the appended text.
 */
export function appendChecklistItem(notes: NotesRepo, text: string, listId?: string): { noteId: string; text: string; created: boolean } {
  const item = text.trim();
  if (!item) throw new Error('empty checklist item');
  const existing = listId ? { id: listId } : findListNote(notes);
  if (!existing) {
    const inbox = createFolder(notes, 'todo', INBOX_FOLDER).id;
    const created = notes.save({ content: `${LIST_NOTE_TITLE}\n${formatTaskLine(item)}`, tags: [TODO_LIST_TAG, inFolderTag(inbox)] });
    return { noteId: created.id, text: item, created: true };
  }
  // Through the document, not the plain-text mirror: the mirror has no checkbox lines once
  // the note has been saved from the editor, and the document is what the editor shows.
  notes.saveDoc(existing.id, appendChecklistItemToDoc(notes.getDoc(existing.id) ?? EMPTY_DOC, item));
  return { noteId: existing.id, text: item, created: false };
}

/** Open (unchecked) items on the list note, for "what's on my list". */
export function readChecklist(notes: NotesRepo): Array<{ checked: boolean; text: string }> {
  const note = findListNote(notes);
  if (!note) return [];
  return readChecklistFromDoc(notes.getDoc(note.id) ?? EMPTY_DOC).filter((i) => i.text !== '');
}
