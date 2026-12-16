import { describe, expect, it } from 'vitest';
import { datesLabel, dayLabel, homeTodos, isOverdue, priorityColors, sortTodos, type HomeTodo, type TodoItem } from './todoModel';

const item = (index: number, extra: Partial<TodoItem> = {}): TodoItem => ({ index, text: `t${index}`, checked: false, priority: null, start: null, due: null, ...extra });

describe('sortTodos', () => {
  const items = [
    item(0, { priority: 5, due: '2026-12-30' }),
    item(1, { priority: 1, due: '2026-12-20', checked: true }),
    item(2, { priority: 1 }),
    item(3, { due: '2026-12-18' }),
    item(4, { priority: 3, due: '2026-12-25' }),
  ];
  const order = (sort: Parameters<typeof sortTodos>[1]): number[] => sortTodos(items, sort).map((i) => i.index);

  it('keeps the order they were added in, either way, with done ones last', () => {
    expect(order('oldest')).toEqual([0, 2, 3, 4, 1]);
    expect(order('newest')).toEqual([4, 3, 2, 0, 1]);
  });

  it('keeps several done ones in the chosen order among themselves', () => {
    const done = [item(0, { checked: true }), item(1), item(2, { checked: true })];
    expect(sortTodos(done, 'oldest').map((i) => i.index)).toEqual([1, 0, 2]);
    expect(sortTodos(done, 'newest').map((i) => i.index)).toEqual([1, 2, 0]);
  });

  it('puts the most important open ones first, ones without a priority after, done ones last', () => {
    expect(order('priority')).toEqual([2, 4, 0, 3, 1]);
  });

  it('puts the soonest due open ones first, ones without a date after, done ones last', () => {
    expect(order('due')).toEqual([3, 4, 0, 2, 1]);
  });

  it('does not change the list it was given', () => {
    sortTodos(items, 'newest');
    expect(items.map((i) => i.index)).toEqual([0, 1, 2, 3, 4]);
  });
});

describe('date labels', () => {
  it('shows the year only when it is not this year', () => {
    expect(dayLabel('2026-12-20', '2026-12-15')).toBe('Dec 20');
    expect(dayLabel('2027-01-03', '2026-12-15')).toBe('Jan 3, 2027');
  });

  it('says due, starts, or a range', () => {
    expect(datesLabel({ start: null, due: '2026-12-20' }, '2026-12-15')).toBe('Due Dec 20');
    expect(datesLabel({ start: '2026-12-18', due: null }, '2026-12-15')).toBe('Starts Dec 18');
    expect(datesLabel({ start: '2026-12-18', due: '2026-12-20' }, '2026-12-15')).toBe('Dec 18 to Dec 20');
    expect(datesLabel({ start: null, due: null })).toBeNull();
  });

  it('calls an open to-do past its due date overdue, but not a done one or one due today', () => {
    expect(isOverdue({ due: '2026-12-14', checked: false }, '2026-12-15')).toBe(true);
    expect(isOverdue({ due: '2026-12-14', checked: true }, '2026-12-15')).toBe(false);
    expect(isOverdue({ due: '2026-12-15', checked: false }, '2026-12-15')).toBe(false);
    expect(isOverdue({ due: null, checked: false }, '2026-12-15')).toBe(false);
  });
});

describe('homeTodos', () => {
  const mk = (index: number, over: Partial<TodoItem>): HomeTodo => ({ listId: 'l', listTitle: 'L', item: { index, text: `t${index}`, checked: false, priority: null, start: null, due: null, ...over } });
  it('keeps overdue, due soon and high ones, overdue first', () => {
    const out = homeTodos(
      [
        mk(0, {}),
        mk(1, { due: '2026-12-20' }),
        mk(2, { due: '2026-12-10' }),
        mk(3, { priority: 2 }),
        mk(4, { due: '2027-02-01' }),
        mk(5, { due: '2026-12-16', checked: true }),
      ],
      '2026-12-15',
    );
    expect(out.map((t) => t.item.index)).toEqual([2, 1, 3]);
  });
});

describe('priorityColors', () => {
  it('runs from red to green with readable numbers', () => {
    expect(priorityColors(1).fill).toBe('#D93A32');
    expect(priorityColors(5).fill).toBe('#1A7A36');
    expect([1, 2, 3, 4, 5].every((p) => priorityColors(p as 1 | 2 | 3 | 4 | 5).ink.length === 7)).toBe(true);
  });
});
