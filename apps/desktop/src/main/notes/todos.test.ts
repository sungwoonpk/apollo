import { beforeEach, describe, expect, it } from 'vitest';
import { appendChecklistItemToDoc, type NoteDoc } from '@apollo/shared';
import { openDb } from '../db/connection';
import { migrate } from '../db/migrate';
import { createRepos, type Repos } from '../db/repos/index';
import { addTodo, listTodos, setTodoChecked } from './todos';

let repos: Repos;

const para = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] });

beforeEach(() => {
  const db = openDb(':memory:');
  migrate(db);
  repos = createRepos(db);
});

describe('To Dos view', () => {
  it('collects checklist items from every note, the list note first', () => {
    const trip = repos.notes.save({ content: 'Trip' });
    repos.notes.saveDoc(trip.id, appendChecklistItemToDoc({ type: 'doc', content: [para('Trip')] }, 'book flight'));
    addTodo(repos.notes, 'buy milk');
    const items = listTodos(repos.notes);
    expect(items.map((i) => `${i.noteTitle}: ${i.text}`)).toEqual(['To-dos: buy milk', 'Trip: book flight']);
    expect(items.every((i) => !i.checked)).toBe(true);
  });

  it('checking an item changes it in its note and back again', () => {
    addTodo(repos.notes, 'buy milk');
    addTodo(repos.notes, 'file taxes');
    const [, second] = listTodos(repos.notes);
    expect(setTodoChecked(repos.notes, second!.noteId, second!.index, true)).toBe(true);
    expect(listTodos(repos.notes).map((i) => i.checked)).toEqual([false, true]);
    const doc = repos.notes.getDoc(second!.noteId) as NoteDoc;
    expect(JSON.stringify(doc)).toContain('"checked":true');
    expect(setTodoChecked(repos.notes, second!.noteId, second!.index, false)).toBe(true);
    expect(listTodos(repos.notes).map((i) => i.checked)).toEqual([false, false]);
  });

  it('skips empty items and notes in the trash, and refuses a missing item', () => {
    const n = repos.notes.save({ content: 'Chores' });
    repos.notes.saveDoc(n.id, appendChecklistItemToDoc(appendChecklistItemToDoc({ type: 'doc', content: [para('Chores')] }, 'sweep'), '  x'));
    expect(listTodos(repos.notes).map((i) => i.text)).toEqual(['sweep', 'x']);
    expect(setTodoChecked(repos.notes, n.id, 9, true)).toBe(false);
    expect(setTodoChecked(repos.notes, 'nope', 0, true)).toBe(false);
    repos.notes.softDelete(n.id);
    expect(listTodos(repos.notes)).toEqual([]);
  });

  it('an item added here is the one voice and the list tool see', () => {
    addTodo(repos.notes, 'renew passport');
    expect(listTodos(repos.notes)).toHaveLength(1);
  });
});
