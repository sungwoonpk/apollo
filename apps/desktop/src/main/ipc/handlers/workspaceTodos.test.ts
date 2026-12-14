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

/** What the To Do tab does, call by call, through the same handlers the app registers. */
describe('To Do tab through the workspace handlers', () => {
  it('creates a folder, adds, checks and removes to-dos, then deletes the folder', () => {
    const h = buildWorkspaceHandlers({ repos, tz: () => 'UTC', openWorkspace: () => undefined, log: () => undefined });
    const { id } = h['todos.createFolder'](invokeChannels['todos.createFolder'].req.parse({ name: 'Work' }));
    expect(h['todos.folders']()).toEqual([{ id, title: 'Work', open: 0, done: 0 }]);

    h['todos.addItem']({ folderId: id, text: 'send report' });
    h['todos.setItem']({ folderId: id, index: 0, checked: true });
    expect(h['todos.items']({ folderId: id })).toEqual([{ index: 0, text: 'send report', checked: true }]);
    expect(h['todos.folders']()[0]).toMatchObject({ open: 0, done: 1 });

    h['todos.removeItem']({ folderId: id, index: 0 });
    expect(h['todos.items']({ folderId: id })).toEqual([]);

    h['notes.delete']({ id });
    expect(h['todos.folders']()).toEqual([]);
  });

  it('every To Do channel is a real, validated channel', () => {
    for (const ch of ['todos.folders', 'todos.items', 'todos.createFolder', 'todos.renameFolder', 'todos.addItem', 'todos.setItem', 'todos.removeItem']) {
      expect(Object.keys(invokeChannels)).toContain(ch);
    }
  });
});
