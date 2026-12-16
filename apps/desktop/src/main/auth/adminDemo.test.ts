import { DateTime } from 'luxon';
import { describe, expect, it } from 'vitest';
import { seedAdminDemo } from './adminDemo';

/** A stand-in for the handlers that remembers what was asked of it. */
function recorder(existing: { notes?: number; noteFolders?: number; folders?: number; loose?: number } = {}) {
  const calls: Array<{ channel: string; req: Record<string, unknown> }> = [];
  let id = 0;
  const call = (async (channel: string, req: Record<string, unknown>) => {
    calls.push({ channel, req });
    if (channel === 'notes.list') return Array.from({ length: existing.notes ?? 0 }, () => ({}));
    if (channel === 'noteFolders.list') return Array.from({ length: existing.noteFolders ?? 0 }, () => ({}));
    if (channel === 'todos.tree') return Array.from({ length: existing.folders ?? 0 }, () => ({}));
    if (channel === 'todos.loose') return Array.from({ length: existing.loose ?? 0 }, () => ({}));
    return { id: `id${++id}` };
  }) as unknown as Parameters<typeof seedAdminDemo>[0];
  return { call, calls, of: (channel: string) => calls.filter((c) => c.channel === channel).map((c) => c.req) };
}

const NOW = DateTime.fromISO('2026-12-16T10:00:00'); // a Wednesday

describe('the admin account\'s sample data', () => {
  it('fills an empty account with events, notes in folders and To Do files', async () => {
    const r = recorder();
    expect(await seedAdminDemo(r.call, NOW)).toBe(true);
    expect(r.of('events.create').length).toBeGreaterThanOrEqual(8);
    expect(r.of('noteFolders.create').map((x) => x['name'])).toEqual(['Trips', 'Work']);
    expect(r.of('notes.save').length).toBeGreaterThanOrEqual(6);
    expect(r.of('notes.pin')).toHaveLength(1);
    expect(r.of('todos.createFolder').map((x) => x['name'])).toEqual(['Work', 'Personal', 'School']);
    // One file with no folder, and the rest inside folders.
    const lists = r.of('todos.createList');
    expect(lists.filter((l) => l['folderId'] === undefined).map((l) => l['name'])).toEqual(['Errands']);
    expect(lists.length).toBeGreaterThanOrEqual(5);
    expect(r.of('todos.addItem').length).toBeGreaterThanOrEqual(15);
    expect(r.of('todos.setItem').length).toBeGreaterThan(0);
  });

  it('colors events by topic: work, health and travel each get their own calendar', async () => {
    const r = recorder();
    await seedAdminDemo(r.call, NOW);
    const cals = r.of('calendars.crud');
    expect(cals.map((c) => c['name'])).toEqual(['Work', 'Health', 'Travel']);
    expect(new Set(cals.map((c) => c['color'])).size).toBe(3);
    const events = r.of('events.create');
    const calOf = (title: string) => events.find((e) => e['title'] === title)?.['calendarId'];
    expect(calOf('Team standup')).toBe(calOf('Design review'));
    expect(calOf('Yoga class')).toBe(calOf('Dentist appointment'));
    expect(new Set([calOf('Team standup'), calOf('Yoga class'), calOf('Weekend in Chicago')]).size).toBe(3);
    // Lunch stays on the account's own Personal calendar.
    expect(calOf('Lunch with Jamie')).toBeUndefined();
  });

  it('dates everything from today, never in the past except one past event', async () => {
    const r = recorder();
    await seedAdminDemo(r.call, NOW);
    const starts = r.of('events.create').map((e) => String(e['startIso']).slice(0, 10));
    expect(starts.filter((d) => d < '2026-12-16')).toHaveLength(1);
    const dues = r.of('todos.addItem').map((i) => i['due']).filter(Boolean) as string[];
    expect(dues.length).toBeGreaterThan(5);
    for (const d of dues) expect(d >= '2026-12-16').toBe(true);
    // Today has something on it, so Home is not empty.
    expect(starts).toContain('2026-12-16');
  });

  it('puts the weekend trip on the coming Saturday', async () => {
    const r = recorder();
    await seedAdminDemo(r.call, NOW);
    const trip = r.of('events.create').find((e) => e['title'] === 'Weekend in Chicago')!;
    expect(DateTime.fromISO(String(trip['startIso'])).weekday).toBe(6);
    expect(trip['allDay']).toBe(true);
  });

  it('adds nothing when there is already data, so signing in again never doubles it', async () => {
    for (const existing of [{ notes: 1 }, { noteFolders: 1 }, { folders: 1 }, { loose: 1 }]) {
      const r = recorder(existing);
      expect(await seedAdminDemo(r.call, NOW)).toBe(false);
      expect(r.calls.every((c) => ['notes.list', 'noteFolders.list', 'todos.tree', 'todos.loose'].includes(c.channel))).toBe(true);
    }
  });
});
