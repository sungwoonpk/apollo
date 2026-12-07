import { beforeEach, describe, expect, it } from 'vitest';
import { openDb } from '../../db/connection';
import { migrate } from '../../db/migrate';
import { createRepos, type Repos } from '../../db/repos/index';
import { buildWorkspaceHandlers } from './workspace';

const CAL = 'google:cal-1';
let repos: Repos;

function setup(opts: { readOnly?: string[] } = {}) {
  const handlers = buildWorkspaceHandlers({
    repos,
    tz: () => 'UTC',
    openWorkspace: () => undefined,
    log: () => undefined,
    isReadOnlyCalendar: (id) => (opts.readOnly ?? []).includes(id),
  });
  return { handlers };
}

function makeEvent(calendarId: string) {
  return repos.events.create({ title: 'Review', startTs: Date.UTC(2026, 10, 9, 17, 0), endTs: null, tz: 'UTC', calendarId });
}

beforeEach(() => {
  const db = openDb(':memory:');
  migrate(db);
  repos = createRepos(db);
});

describe('events.update changing the calendar (backlog I7)', () => {
  it('applies the move together with the other edits', () => {
    const ev = makeEvent('default');
    const { handlers } = setup();
    handlers['events.update']({ id: ev.id, patch: { title: 'Design review', calendarId: CAL }, scope: 'all' });
    expect(repos.events.get(ev.id)).toMatchObject({ title: 'Design review', calendarId: CAL });
  });

  it('refuses a move onto a read-only calendar and changes nothing', () => {
    const ev = makeEvent('default');
    const { handlers } = setup({ readOnly: [CAL] });
    expect(() => handlers['events.update']({ id: ev.id, patch: { title: 'X', calendarId: CAL }, scope: 'all' })).toThrow(/read-only/i);
    expect(repos.events.get(ev.id)).toMatchObject({ title: 'Review', calendarId: 'default' });
  });
});
