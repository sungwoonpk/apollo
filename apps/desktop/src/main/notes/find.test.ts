import { beforeEach, describe, expect, it } from 'vitest';
import { openDb } from '../db/connection';
import { migrate } from '../db/migrate';
import { createRepos, type Repos } from '../db/repos/index';
import { findNotes } from './find';
import { addItem, createFolder, createList } from './todos';

let repos: Repos;

beforeEach(() => {
  const db = openDb(':memory:');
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
});
