import { beforeEach, describe, expect, it } from 'vitest';
import { openDb } from '../db/connection';
import { migrate } from '../db/migrate';
import { createRepos, type Repos } from '../db/repos/index';
import { TODO_FOLDER_TAG } from '../db/repos/notes';
import { appendChecklistItem, INBOX_FOLDER, LIST_NOTE_TITLE } from './listNote';
import { addItem, createFolder, createList, listItems, removeItem, renameFolder, renameList, setItemChecked, todoTree, updateItem } from './todos';

let repos: Repos;

beforeEach(() => {
  const db = openDb(':memory:');
  migrate(db);
  repos = createRepos(db);
});

/** A folder with one To Do file in it. */
function fileIn(folder: string, file: string): { folderId: string; listId: string } {
  const folderId = createFolder(repos.notes, folder).id;
  return { folderId, listId: createList(repos.notes, folderId, file).id };
}

describe('To Do folders and files', () => {
  it('makes folders in order, and asking for a name that exists gives back the same folder', () => {
    const work = createFolder(repos.notes, 'Work');
    createFolder(repos.notes, 'School');
    expect(createFolder(repos.notes, '  work ').id).toBe(work.id);
    expect(todoTree(repos.notes).map((f) => f.title)).toEqual(['Work', 'School']);
    expect(() => createFolder(repos.notes, '   ')).toThrow('empty folder name');
  });

  it('makes files inside a folder with the name the person gives, one name once per folder', () => {
    const { folderId, listId } = fileIn('Personal', 'Weekend');
    createList(repos.notes, folderId, 'Groceries');
    expect(createList(repos.notes, folderId, ' weekend ').id).toBe(listId);
    expect(todoTree(repos.notes)[0]).toMatchObject({ title: 'Personal', lists: [{ title: 'Weekend' }, { title: 'Groceries' }] });
    expect(() => createList(repos.notes, 'nope', 'X')).toThrow('folder not found');
  });

  it('keeps folders and files out of the Notes list but still searchable', () => {
    const { listId } = fileIn('Personal', 'Groceries');
    addItem(repos.notes, listId, 'buy oat milk');
    repos.notes.save({ content: 'A normal note' });
    expect(repos.notes.list({ limit: 50 }).map((n) => n.title)).toEqual(['A normal note']);
    expect(repos.notes.list({ query: 'milk', limit: 50 })).toEqual([]);
    expect(repos.notes.search('milk')).toHaveLength(1);
  });

  it('adds, checks, unchecks and removes to-dos in a file, and counts them up to the folder', () => {
    const { listId } = fileIn('Work', 'This week');
    addItem(repos.notes, listId, 'send report');
    addItem(repos.notes, listId, 'book room');
    expect(listItems(repos.notes, listId)!.map((i) => [i.text, i.checked])).toEqual([['send report', false], ['book room', false]]);
    expect(setItemChecked(repos.notes, listId, 0, true)).toBe(true);
    expect(todoTree(repos.notes)[0]).toMatchObject({ open: 1, done: 1, lists: [{ open: 1, done: 1 }] });
    // A checked item stays where it was.
    expect(listItems(repos.notes, listId)!.map((i) => i.text)).toEqual(['send report', 'book room']);
    expect(removeItem(repos.notes, listId, 0)).toBe(true);
    expect(listItems(repos.notes, listId)!.map((i) => i.text)).toEqual(['book room']);
    expect(setItemChecked(repos.notes, listId, 9, true)).toBe(false);
    expect(removeItem(repos.notes, listId, 9)).toBe(false);
  });

  it('does not treat a folder as a file', () => {
    const { folderId } = fileIn('Work', 'This week');
    expect(addItem(repos.notes, folderId, 'x')).toBe(false);
    expect(listItems(repos.notes, folderId)).toBeNull();
  });

  it('renames folders and files and keeps what is inside', () => {
    const { folderId, listId } = fileIn('Work', 'This week');
    addItem(repos.notes, listId, 'send report');
    expect(renameFolder(repos.notes, folderId, 'Day Job')).toBe(true);
    expect(renameList(repos.notes, listId, 'Next week')).toBe(true);
    expect(todoTree(repos.notes)[0]).toMatchObject({ title: 'Day Job', lists: [{ title: 'Next week', open: 1 }] });
    expect(renameFolder(repos.notes, folderId, '  ')).toBe(false);
  });

  it('puts what voice adds into the To-dos file of the Inbox folder', () => {
    appendChecklistItem(repos.notes, 'buy milk');
    appendChecklistItem(repos.notes, 'call mom');
    const [inbox] = todoTree(repos.notes);
    expect(inbox).toMatchObject({ title: INBOX_FOLDER, lists: [{ title: LIST_NOTE_TITLE, open: 2 }] });
    expect(listItems(repos.notes, inbox!.lists[0]!.id)!.map((i) => i.text)).toEqual(['buy milk', 'call mom']);
  });

  it('turns the older To-dos note into a file of the Inbox folder, and voice keeps adding to it', () => {
    repos.notes.save({ content: 'To-dos\n- [ ] renew passport' });
    appendChecklistItem(repos.notes, 'buy milk');
    const tree = todoTree(repos.notes);
    expect(tree.map((f) => f.title)).toEqual([INBOX_FOLDER]);
    expect(listItems(repos.notes, tree[0]!.lists[0]!.id)!.map((i) => i.text)).toEqual(['renew passport', 'buy milk']);
    expect(repos.notes.list({ limit: 50 })).toEqual([]);
  });

  it('moves the to-dos of a folder from before files into a file of that folder', () => {
    const old = repos.notes.save({ content: 'Work\n- [ ] send report\n- [x] book room', tags: [TODO_FOLDER_TAG] });
    const [work] = todoTree(repos.notes);
    expect(work).toMatchObject({ id: old.id, title: 'Work', open: 1, done: 1, lists: [{ title: 'To Do', open: 1, done: 1 }] });
    // Asking again does not move anything twice.
    expect(todoTree(repos.notes)[0]!.lists).toHaveLength(1);
  });
});

describe('To Do details', () => {
  it('gives an item a priority and dates, and lists them with it', () => {
    const { listId } = fileIn('Work', 'This week');
    addItem(repos.notes, listId, 'send report');
    addItem(repos.notes, listId, 'call mom');
    expect(updateItem(repos.notes, listId, 1, { priority: 1, start: '2026-12-18', due: '2026-12-20' })).toBe(true);
    expect(listItems(repos.notes, listId)).toEqual([
      { index: 0, text: 'send report', checked: false, priority: null, start: null, due: null },
      { index: 1, text: 'call mom', checked: false, priority: 1, start: '2026-12-18', due: '2026-12-20' },
    ]);
  });

  it('keeps details when the item is checked, and clears one with null', () => {
    const { listId } = fileIn('Work', 'This week');
    addItem(repos.notes, listId, 'send report');
    updateItem(repos.notes, listId, 0, { priority: 5, due: '2026-12-20' });
    setItemChecked(repos.notes, listId, 0, true);
    expect(listItems(repos.notes, listId)![0]).toMatchObject({ checked: true, priority: 5, due: '2026-12-20' });
    updateItem(repos.notes, listId, 0, { due: null });
    expect(listItems(repos.notes, listId)![0]).toMatchObject({ priority: 5, due: null });
  });

  it('rewords an item and keeps its check, priority and date', () => {
    const { listId } = fileIn('Work', 'This week');
    addItem(repos.notes, listId, 'send report', { priority: 2, due: '2026-12-20' });
    addItem(repos.notes, listId, 'call mom');
    setItemChecked(repos.notes, listId, 0, true);
    expect(updateItem(repos.notes, listId, 0, { text: '  send the report to Priya  ' })).toBe(true);
    const items = listItems(repos.notes, listId)!;
    expect(items[0]).toMatchObject({ text: 'send the report to Priya', checked: true, priority: 2, due: '2026-12-20' });
    expect(items[1]).toMatchObject({ text: 'call mom' });
    // Blank wording changes nothing.
    updateItem(repos.notes, listId, 1, { text: '   ' });
    expect(listItems(repos.notes, listId)![1]).toMatchObject({ text: 'call mom' });
  });

  it('refuses a start after the due date, and a missing file or item', () => {
    const { listId } = fileIn('Work', 'This week');
    addItem(repos.notes, listId, 'send report');
    expect(updateItem(repos.notes, listId, 0, { start: '2026-12-22', due: '2026-12-20' })).toBe(false);
    updateItem(repos.notes, listId, 0, { due: '2026-12-20' });
    expect(updateItem(repos.notes, listId, 0, { start: '2026-12-21' })).toBe(false);
    expect(updateItem(repos.notes, listId, 5, { priority: 1 })).toBe(false);
    expect(updateItem(repos.notes, 'nope', 0, { priority: 1 })).toBe(false);
  });
});
