import { fmtDateIso, STRINGS, type TodoPriority } from '@apollo/shared';

/** One to-do as the To Do page gets it. `index` is its place in the file, which never changes with sorting. */
export interface TodoItem {
  index: number;
  text: string;
  checked: boolean;
  priority: TodoPriority | null;
  start: string | null;
  due: string | null;
}

export type TodoSort = 'oldest' | 'newest' | 'priority' | 'due';
export const TODO_SORTS: TodoSort[] = ['oldest', 'newest', 'priority', 'due'];

const RANK: Record<TodoPriority, number> = { high: 0, medium: 1, low: 2 };

/**
 * The order to show to-dos in. Oldest and newest follow when they were added.
 * Priority and due date put open to-dos first, and among them the most
 * important or the soonest due; ones with no priority or no date come after.
 */
export function sortTodos(items: TodoItem[], sort: TodoSort): TodoItem[] {
  const list = [...items];
  if (sort === 'oldest') return list.sort((a, b) => a.index - b.index);
  if (sort === 'newest') return list.sort((a, b) => b.index - a.index);
  const key = (i: TodoItem): number | string =>
    sort === 'priority' ? (i.priority ? RANK[i.priority] : 9) : (i.due ?? '9999-99-99');
  return list.sort((a, b) => {
    if (a.checked !== b.checked) return a.checked ? 1 : -1;
    const ka = key(a);
    const kb = key(b);
    if (ka !== kb) return ka < kb ? -1 : 1;
    return a.index - b.index;
  });
}

/** Today as YYYY-MM-DD in local time. */
export function todayIso(now = new Date()): string {
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/** "Dec 20", with the year only when it is not this year. */
export function dayLabel(iso: string, today = todayIso()): string {
  const day = fmtDateIso(iso, 'date');
  return iso.slice(0, 4) === today.slice(0, 4) ? day : `${day}, ${iso.slice(0, 4)}`;
}

/** What the dates of a to-do say in one line, or null when it has none. */
export function datesLabel(item: Pick<TodoItem, 'start' | 'due'>, today = todayIso()): string | null {
  const n = STRINGS.workspace.notes;
  if (item.start && item.due) return n.todoRange(dayLabel(item.start, today), dayLabel(item.due, today));
  if (item.due) return n.todoDueOn(dayLabel(item.due, today));
  if (item.start) return n.todoStartsOn(dayLabel(item.start, today));
  return null;
}

/** Past its due date and still open. */
export function isOverdue(item: Pick<TodoItem, 'due' | 'checked'>, today = todayIso()): boolean {
  return !item.checked && item.due !== null && item.due < today;
}

export function priorityLabel(p: TodoPriority): string {
  const n = STRINGS.workspace.notes;
  return p === 'high' ? n.todoPriorityHigh : p === 'medium' ? n.todoPriorityMedium : n.todoPriorityLow;
}

/** A to-do with the To Do file it lives in, for Home. */
export interface HomeTodo {
  listId: string;
  listTitle: string;
  item: TodoItem;
}

/**
 * What Home's To Do widget shows: open to-dos that are overdue, due within a
 * week, or marked high. Overdue first, then by due date, then high ones with no date.
 */
export function homeTodos(all: HomeTodo[], today = todayIso(), max = 6): HomeTodo[] {
  const weekOut = new Date(`${today}T12:00:00`);
  weekOut.setDate(weekOut.getDate() + 7);
  const horizon = todayIso(weekOut);
  const wanted = all.filter(({ item }) => !item.checked && ((item.due !== null && item.due <= horizon) || item.priority === 'high'));
  const key = (t: HomeTodo): string => t.item.due ?? '9999-99-99';
  return wanted
    .sort((a, b) => {
      const ka = key(a);
      const kb = key(b);
      if (ka !== kb) return ka < kb ? -1 : 1;
      const ra = a.item.priority ? RANK[a.item.priority] : 9;
      const rb = b.item.priority ? RANK[b.item.priority] : 9;
      return ra - rb;
    })
    .slice(0, max);
}
