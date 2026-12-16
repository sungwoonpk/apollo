import { beforeEach, describe, expect, it } from 'vitest';
import { invokeChannels } from '@apollo/shared';
import { openDb } from '../../db/connection';
import { migrate } from '../../db/migrate';
import { createRepos, type Repos } from '../../db/repos/index';
import { buildWorkspaceHandlers } from './workspace';

let repos: Repos;

beforeEach(() => {
  const db = openDb(':memory:');
  migrate(db);
  repos = createRepos(db);
});

const handlers = () => buildWorkspaceHandlers({ repos, tz: () => 'UTC', openWorkspace: () => undefined, log: () => undefined });

/** What the To Do page does, call by call, through the same handlers the app registers. */
describe('To Do page through the workspace handlers', () => {
  it('makes a folder and a file, adds, details, checks and removes to-dos, then deletes the folder with one Undo', () => {
    const h = handlers();
    const { id: folderId } = h['todos.createFolder'](invokeChannels['todos.createFolder'].req.parse({ name: 'Personal' }));
    const { id: listId } = h['todos.createList'](invokeChannels['todos.createList'].req.parse({ folderId, name: 'Weekend' }));
    expect(h['todos.tree']()).toEqual([{ id: folderId, title: 'Personal', open: 0, done: 0, lists: [{ id: listId, title: 'Weekend', open: 0, done: 0 }] }]);

    h['todos.addItem']({ listId, text: 'send report' });
    h['todos.updateItem']({ listId, index: 0, priority: 1, due: '2026-12-20' });
    h['todos.setItem']({ listId, index: 0, checked: true });
    expect(h['todos.items']({ listId })).toEqual([{ index: 0, text: 'send report', checked: true, priority: 1, start: null, due: '2026-12-20' }]);
    expect(() => h['todos.updateItem']({ listId, index: 0, start: '2026-12-25' })).toThrow();

    h['todos.removeItem']({ listId, index: 0 });
    expect(h['todos.items']({ listId })).toEqual([]);

    const { undoToken } = h['folders.delete']({ id: folderId });
    expect(h['todos.tree']()).toEqual([]);
    h['undo.apply']({ undoToken });
    expect(h['todos.tree']()[0]!.lists.map((l) => l.id)).toEqual([listId]);
  });

  it('keeps To Do files that sit in no folder, apart from the folders', () => {
    const h = handlers();
    const { id: folderId } = h['todos.createFolder']({ name: 'Work' });
    const { id: inFolder } = h['todos.createList']({ folderId, name: 'Launch' });
    const { id: loose } = h['todos.createList']({ name: 'Errands' });
    // The same name in the same place is the same file; in another place it is a new one.
    expect(h['todos.createList']({ folderId: null, name: 'errands' })).toEqual({ id: loose });
    expect(h['todos.createList']({ folderId, name: 'Errands' }).id).not.toBe(loose);

    h['todos.addItem']({ listId: loose, text: 'post office' });
    expect(h['todos.loose']()).toEqual([{ id: loose, title: 'Errands', open: 1, done: 0 }]);
    expect(h['todos.tree']().flatMap((f) => f.lists.map((l) => l.id))).not.toContain(loose);
    expect(h['todos.tree']()[0]!.lists.map((l) => l.id)).toContain(inFolder);
    expect(h['todos.items']({ listId: loose }).map((i) => i.text)).toEqual(['post office']);

    // Deleting it goes to the Trash with an Undo, like any file.
    const { undoToken } = h['notes.delete']({ id: loose });
    expect(h['todos.loose']()).toEqual([]);
    h['undo.apply']({ undoToken });
    expect(h['todos.loose']().map((l) => l.id)).toEqual([loose]);
  });

  it('removes to-dos one or several at a time, and Undo brings them back where they were', () => {
    const h = handlers();
    const { id: folderId } = h['todos.createFolder']({ name: 'Home' });
    const { id: listId } = h['todos.createList']({ folderId, name: 'Chores' });
    for (const text of ['a', 'b', 'c', 'd']) h['todos.addItem']({ listId, text });
    const texts = (): string[] => h['todos.items']({ listId }).map((i) => i.text);

    const one = h['todos.removeItem']({ listId, index: 1 });
    expect(texts()).toEqual(['a', 'c', 'd']);
    h['undo.apply']({ undoToken: one.undoToken });
    expect(texts()).toEqual(['a', 'b', 'c', 'd']);

    const many = h['todos.removeItems']({ listId, indices: [0, 2, 2] });
    expect(texts()).toEqual(['b', 'd']);
    h['undo.apply']({ undoToken: many.undoToken });
    expect(texts()).toEqual(['a', 'b', 'c', 'd']);

    expect(() => h['todos.removeItems']({ listId, indices: [9] })).toThrow();
    expect(texts()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('keeps a Trash for To Do apart from the one for Notes', () => {
    const h = handlers();
    const { id: folderId } = h['todos.createFolder']({ name: 'Work' });
    const { id: inFolder } = h['todos.createList']({ folderId, name: 'Launch' });
    const { id: loose } = h['todos.createList']({ name: 'Errands' });
    const note = h['notes.save']({ content: 'Plain note' });

    h['notes.delete']({ id: loose });
    h['notes.delete']({ id: note.id });
    const todoIds = h['notes.trash']({ todo: true }).map((t) => t.id);
    const noteIds = h['notes.trash']({}).map((t) => t.id);
    expect(todoIds).toEqual([loose]);
    expect(noteIds).toEqual([note.id]);

    // Emptying one Trash leaves the other alone.
    h['notes.emptyTrash']({ todo: true });
    expect(h['notes.trash']({ todo: true })).toEqual([]);
    expect(h['notes.trash']({}).map((t) => t.id)).toEqual([note.id]);
    expect(inFolder).toBeTruthy();
  });

  it('restoring a To Do file whose folder is in the Trash brings it back loose', () => {
    const h = handlers();
    const { id: folderId } = h['todos.createFolder']({ name: 'Work' });
    const { id: listId } = h['todos.createList']({ folderId, name: 'Launch' });
    h['notes.delete']({ id: listId });
    h['folders.delete']({ id: folderId });
    h['notes.restore']({ id: listId });
    expect(h['todos.loose']().map((l) => l.id)).toEqual([listId]);
    expect(h['todos.tree']()).toEqual([]);
  });

  it('every To Do and folder channel is a real, validated channel', () => {
    for (const ch of ['todos.tree', 'todos.loose', 'todos.items', 'todos.createFolder', 'todos.renameFolder', 'todos.createList', 'todos.renameList', 'todos.addItem', 'todos.setItem', 'todos.updateItem', 'todos.removeItem', 'todos.removeItems', 'folders.delete', 'noteFolders.list', 'noteFolders.create', 'noteFolders.rename', 'notes.move']) {
      expect(Object.keys(invokeChannels)).toContain(ch);
    }
  });
});

describe('Notes folders through the workspace handlers', () => {
  it('makes a folder, moves a note in and out, and lists notes with their folder', () => {
    const h = handlers();
    const { id: folderId } = h['noteFolders.create']({ name: 'Ideas' });
    const note = h['notes.save']({ content: 'Launch plan' });
    h['notes.move']({ id: note.id, folderId });
    expect(h['noteFolders.list']()).toEqual([{ id: folderId, title: 'Ideas', count: 1 }]);
    expect(h['notes.list']({ limit: 50 })).toEqual([expect.objectContaining({ id: note.id, folderId })]);
    h['notes.move']({ id: note.id, folderId: null });
    expect(h['notes.list']({ limit: 50 })[0]!.folderId).toBeNull();
    expect(() => h['notes.move']({ id: note.id, folderId: 'nope' })).toThrow();
  });

  it('deleting a folder sends its notes to the Trash too, and Undo brings all back', () => {
    const h = handlers();
    const { id: folderId } = h['noteFolders.create']({ name: 'Ideas' });
    const note = h['notes.save']({ content: 'Launch plan' });
    h['notes.move']({ id: note.id, folderId });
    const { undoToken } = h['folders.delete']({ id: folderId });
    expect(h['noteFolders.list']()).toEqual([]);
    expect(h['notes.list']({ limit: 50 })).toEqual([]);
    h['undo.apply']({ undoToken });
    expect(h['notes.list']({ limit: 50 })[0]).toMatchObject({ id: note.id, folderId });
  });
});
