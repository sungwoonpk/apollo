import { beforeEach, describe, expect, it } from 'vitest';
import { openDb } from '../db/connection';
import { migrate } from '../db/migrate';
import { createRepos, type Repos } from '../db/repos/index';
import { appendChecklistItem } from './listNote';
import { addItem, createFolder, folderItems, listFolders, removeItem, renameFolder, setItemChecked } from './todos';

let repos: Repos;

beforeEach(() => {
  const db = openDb(':memory:');
  migrate(db);
  repos = createRepos(db);
});

describe('To Do folders', () => {
  it('makes folders in order, and asking for a name that exists gives back the same folder', () => {
    const work = createFolder(repos.notes, 'Work');
    createFolder(repos.notes, 'School');
    expect(createFolder(repos.notes, '  work ').id).toBe(work.id);
    expect(listFolders(repos.notes).map((f) => f.title)).toEqual(['Work', 'School']);
    expect(() => createFolder(repos.notes, '   ')).toThrow('empty folder name');
  });

  it('keeps folders out of the Notes list but still searchable', () => {
    const f = createFolder(repos.notes, 'Groceries');
    addItem(repos.notes, f.id, 'buy oat milk');
    repos.notes.save({ content: 'A normal note' });
    expect(repos.notes.list({ limit: 50 }).map((n) => n.title)).toEqual(['A normal note']);
    expect(repos.notes.list({ query: 'milk', limit: 50 })).toEqual([]);
    expect(repos.notes.search('milk')).toHaveLength(1);
  });

  it('adds, checks, unchecks and removes to-dos inside a folder, counting them', () => {
    const f = createFolder(repos.notes, 'Work');
    addItem(repos.notes, f.id, 'send report');
    addItem(repos.notes, f.id, 'book room');
    expect(folderItems(repos.notes, f.id)).toEqual([
      { index: 0, text: 'send report', checked: false },
      { index: 1, text: 'book room', checked: false },
    ]);
    expect(setItemChecked(repos.notes, f.id, 0, true)).toBe(true);
    expect(listFolders(repos.notes)[0]).toMatchObject({ open: 1, done: 1 });
    // A checked item stays where it was.
    expect(folderItems(repos.notes, f.id)!.map((i) => i.text)).toEqual(['send report', 'book room']);
    expect(setItemChecked(repos.notes, f.id, 0, false)).toBe(true);
    expect(removeItem(repos.notes, f.id, 0)).toBe(true);
    expect(folderItems(repos.notes, f.id)).toEqual([{ index: 0, text: 'book room', checked: false }]);
    expect(setItemChecked(repos.notes, f.id, 9, true)).toBe(false);
    expect(removeItem(repos.notes, f.id, 9)).toBe(false);
  });

  it('renames a folder and keeps its to-dos', () => {
    const f = createFolder(repos.notes, 'Work');
    addItem(repos.notes, f.id, 'send report');
    expect(renameFolder(repos.notes, f.id, 'Day Job')).toBe(true);
    expect(listFolders(repos.notes)[0]).toMatchObject({ title: 'Day Job', open: 1 });
    expect(renameFolder(repos.notes, f.id, '  ')).toBe(false);
  });

  it('turns the older To-dos list note into a folder, and voice keeps adding to it', () => {
    repos.notes.save({ content: 'To-dos\n- [ ] renew passport' });
    expect(listFolders(repos.notes).map((f) => f.title)).toEqual(['To-dos']);
    appendChecklistItem(repos.notes, 'buy milk');
    expect(folderItems(repos.notes, listFolders(repos.notes)[0]!.id)!.map((i) => i.text)).toEqual(['renew passport', 'buy milk']);
    expect(repos.notes.list({ limit: 50 })).toEqual([]);
  });

  it('a folder in the trash is gone from the list, and refuses new to-dos', () => {
    const f = createFolder(repos.notes, 'Work');
    repos.notes.softDelete(f.id);
    expect(listFolders(repos.notes)).toEqual([]);
    expect(addItem(repos.notes, f.id, 'x')).toBe(false);
    expect(folderItems(repos.notes, f.id)).toBeNull();
  });
});
