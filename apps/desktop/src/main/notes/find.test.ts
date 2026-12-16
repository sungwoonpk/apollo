import { beforeEach, describe, expect, it } from 'vitest';
import { openDb } from '../db/connection';
import { migrate } from '../db/migrate';
import { createRepos, type Repos } from '../db/repos/index';
import { findNotes } from './find';
import { addItem, createFolder, createList } from './todos';

let repos: Repos;
let db: ReturnType<typeof openDb>;

beforeEach(() => {
  db = openDb(':memory:');
  migrate(db);
  repos = createRepos(db);
});

describe('findNotes', () => {
  it('lists only notes that really contain the typed text, ignoring case', () => {
    repos.notes.save({ content: 'Groceries\nmilk and eggs' });
    repos.notes.save({ content: 'Ideas\nAim high this year' });
    const found = findNotes(repos.notes, 'aim', 10);
    expect(found.map((f) => f.title)).toEqual(['Ideas']);
    expect(found[0]?.snippet).toContain('Aim high');
    expect(found[0]?.todo).toBe(false);
  });

  it('finds a to-do inside a To Do file and says it belongs to To Do', () => {
    const folder = createFolder(repos.notes, 'Work');
    const list = createList(repos.notes, folder.id, 'Goals');
    addItem(repos.notes, list.id, 'Aim');
    const found = findNotes(repos.notes, 'Aim', 10);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ id: list.id, title: 'Goals', todo: true });
  });

  it('puts title matches first and returns nothing for blank text', () => {
    repos.notes.save({ content: 'Weekly\nplan the budget' });
    repos.notes.save({ content: 'Budget\nsomething' });
    expect(findNotes(repos.notes, 'budget', 10).map((f) => f.title)).toEqual(['Budget', 'Weekly']);
    expect(findNotes(repos.notes, '   ', 10)).toEqual([]);
  });

  it('todoOnly looks only through To Do, so many plain notes cannot crowd a match out of the limit', () => {
    const folder = createFolder(repos.notes, 'Work');
    const list = createList(repos.notes, folder.id, 'Goals');
    addItem(repos.notes, list.id, 'prepare the meeting');
    // Newer notes come first in the search, so they fill the limit before the older To Do file is reached.
    db.prepare('UPDATE notes SET updated_at = 1 WHERE id = ?').run(list.id);
    for (let i = 0; i < 12; i++) repos.notes.save({ content: `Note ${i}\nmeeting about plans` });
    expect(findNotes(repos.notes, 'meeting', 5).some((f) => f.id === list.id)).toBe(false);
    expect(findNotes(repos.notes, 'meeting', 5, true).map((f) => f.id)).toEqual([list.id]);
  });

  it('treats runs of spaces in the typed text like the text it searches', () => {
    repos.notes.save({ content: 'Shopping\nbuy milk  and eggs' });
    expect(findNotes(repos.notes, 'milk   and', 10)).toHaveLength(1);
  });
});
