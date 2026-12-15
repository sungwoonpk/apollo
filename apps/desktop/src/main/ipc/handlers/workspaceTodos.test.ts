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
    h['todos.updateItem']({ listId, index: 0, priority: 'high', due: '2026-12-20' });
    h['todos.setItem']({ listId, index: 0, checked: true });
    expect(h['todos.items']({ listId })).toEqual([{ index: 0, text: 'send report', checked: true, priority: 'high', start: null, due: '2026-12-20' }]);
    expect(() => h['todos.updateItem']({ listId, index: 0, start: '2026-12-25' })).toThrow();

    h['todos.removeItem']({ listId, index: 0 });
    expect(h['todos.items']({ listId })).toEqual([]);

    const { undoToken } = h['folders.delete']({ id: folderId });
    expect(h['todos.tree']()).toEqual([]);
    h['undo.apply']({ undoToken });
    expect(h['todos.tree']()[0]!.lists.map((l) => l.id)).toEqual([listId]);
  });

  it('every To Do and folder channel is a real, validated channel', () => {
    for (const ch of ['todos.tree', 'todos.items', 'todos.createFolder', 'todos.renameFolder', 'todos.createList', 'todos.renameList', 'todos.addItem', 'todos.setItem', 'todos.updateItem', 'todos.removeItem', 'folders.delete', 'noteFolders.list', 'noteFolders.create', 'noteFolders.rename', 'notes.move']) {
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
