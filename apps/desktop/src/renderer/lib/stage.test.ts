import { describe, expect, it } from 'vitest';
import { cardCopyText, isStageCard, nudgeCopyText, sentenceToRow, stageCopyText, stageDeepLink, stageRowCount, stageTitle } from './stage';
import type { CardPayload, SuggestionDTO } from '@apollo/shared';

const news: CardPayload = { kind: 'newsList', items: [
  { title: 'A', source: 's', url: 'https://x/a', summary: '' },
  { title: 'B', source: 's', url: 'https://x/b', summary: '' },
  { title: 'C', source: 's', url: 'https://x/c', summary: '' },
] };
const weather: CardPayload = { kind: 'weather', place: 'Columbus', now: { tempF: 80, feelsF: 82, condition: 'Sunny', precipPct: 0, windMph: 5 }, days: [] };
const brief: CardPayload = { kind: 'brief', sections: [{ kind: 'text', body: 'one' }, { kind: 'text', body: 'two' }] };
const eventList: CardPayload = { kind: 'eventList', title: 'Today', events: [
  { id: 'e1', title: 'Standup', startTs: Date.parse('2026-07-14T09:00:00Z'), endTs: null, tz: 'UTC', allDay: false, rrule: null, location: null, notes: null, calendarId: 'default', color: '#007AFF' },
] };
const textCard: CardPayload = { kind: 'text', body: 'hi' };

describe('isStageCard (E4 trigger)', () => {
  it('only voice-source brief/newsList/weather/eventList qualify', () => {
    expect(isStageCard(news, 'voice')).toBe(true);
    expect(isStageCard(weather, 'voice')).toBe(true);
    expect(isStageCard(brief, 'voice')).toBe(true);
    expect(isStageCard(eventList, 'voice')).toBe(true);
    expect(isStageCard(textCard, 'voice')).toBe(false);
    expect(isStageCard(news, 'text')).toBe(false); // text source never stages
  });
});

describe('stageRowCount', () => {
  it('counts news items / brief sections / events', () => {
    expect(stageRowCount(news)).toBe(3);
    expect(stageRowCount(brief)).toBe(2);
    expect(stageRowCount(eventList)).toBe(1);
    expect(stageRowCount(weather)).toBe(0);
  });
});

describe('sentenceToRow (best-effort, never throws)', () => {
  it('lead-in + one-per-row: sentence 0 highlights nothing, 1→row0', () => {
    expect(sentenceToRow(0, 3, 4)).toBeNull();
    expect(sentenceToRow(1, 3, 4)).toBe(0);
    expect(sentenceToRow(3, 3, 4)).toBe(2);
    expect(sentenceToRow(4, 3, 4)).toBeNull();
  });
  it('exact one-per-row mapping', () => {
    expect(sentenceToRow(0, 3, 3)).toBe(0);
    expect(sentenceToRow(2, 3, 3)).toBe(2);
    expect(sentenceToRow(3, 3, 3)).toBeNull();
  });
  it('no rows or bad input → null (no highlight)', () => {
    expect(sentenceToRow(0, 0, 5)).toBeNull();
    expect(sentenceToRow(-1, 3, 3)).toBeNull();
    expect(sentenceToRow(0, 3, 0)).toBeNull();
  });
  it('proportional fallback stays in range', () => {
    const r = sentenceToRow(5, 3, 10);
    expect(r === null || (r >= 0 && r < 3)).toBe(true);
  });
});

describe('stageTitle + stageDeepLink', () => {
  const s = { morningBrief: 'Morning brief', weatherIn: (p: string) => `Today's weather in ${p}`, news: 'Latest news', schedule: 'Your schedule' };
  it('titles per kind', () => {
    expect(stageTitle(brief, s)).toBe('Morning brief');
    expect(stageTitle(weather, s)).toBe("Today's weather in Columbus");
    expect(stageTitle(news, s)).toBe('Latest news');
    expect(stageTitle(eventList, s)).toBe('Your schedule');
  });
  it('deep links: brief/weather→today, eventList→calendar at first event date, news→null', () => {
    expect(stageDeepLink(brief)).toEqual({ view: 'today' });
    expect(stageDeepLink(weather)).toEqual({ view: 'today' });
    expect(stageDeepLink(eventList)).toEqual({ view: 'calendar', dateIso: '2026-07-14' });
    expect(stageDeepLink(news)).toBeNull();
  });
});

describe('stageCopyText (I5.4 copy action)', () => {
  const ctx = { locale: 'en-US', timeFormat: '12h' as const };

  it('starts with the Stage title and lists the weather the card shows', () => {
    const w: CardPayload = {
      ...(weather as Extract<CardPayload, { kind: 'weather' }>),
      days: [{ dateIso: '2026-07-15', hiF: 88, loF: 70, condition: 'Sunny', precipPct: 0 }],
    };
    expect(stageCopyText(w, "Today's weather in Columbus", ctx)).toBe(
      "Today's weather in Columbus\n80° Sunny\nWed: 88° / 70° Sunny",
    );
  });

  it('keeps each headline with its source and link, since the link is what you copy a headline for', () => {
    expect(stageCopyText(news, 'Latest news', ctx)).toBe(
      'Latest news\nA (s)\nhttps://x/a\nB (s)\nhttps://x/b\nC (s)\nhttps://x/c',
    );
  });

  it('puts the day and time on every event, in the event\'s own timezone', () => {
    expect(stageCopyText(eventList, 'Your schedule', ctx)).toBe('Your schedule\nTue, Jul 14 · 9:00 AM · Standup');
    const allDay: CardPayload = {
      kind: 'eventList',
      title: 'Today',
      events: [{ ...(eventList as Extract<CardPayload, { kind: 'eventList' }>).events[0]!, allDay: true, title: 'Holiday' }],
    };
    expect(stageCopyText(allDay, 'Your schedule', ctx)).toBe('Your schedule\nTue, Jul 14 · All day · Holiday');
  });

  it('joins brief sections with a blank line and keeps nested cards readable', () => {
    expect(stageCopyText(brief, 'Morning brief', ctx)).toBe('Morning brief\none\n\ntwo');
    const nested: CardPayload = { kind: 'brief', sections: [{ kind: 'text', body: 'lead' }, news] };
    expect(stageCopyText(nested, 'Morning brief', ctx)).toContain('lead\n\nA (s)\nhttps://x/a');
  });

  it('returns just the title for a card with nothing to copy, and never throws', () => {
    const empty: CardPayload = { kind: 'newsList', items: [] };
    expect(stageCopyText(empty, 'Latest news', ctx)).toBe('Latest news');
    expect(stageCopyText({ kind: 'timer', id: 't', label: null, endsAt: 0 }, '', ctx)).toBe('');
  });
});

describe('cardCopyText and nudgeCopyText (I5.4 on compact cards)', () => {
  it('a text card copies its body, with no title line', () => {
    expect(cardCopyText(textCard)).toBe('hi');
  });

  it('a card with nothing to copy yields an empty string, so no button shows', () => {
    expect(cardCopyText({ kind: 'timer', id: 't1', label: 'Tea', endsAt: 1 })).toBe('');
  });

  const nudge: SuggestionDTO = {
    id: 's1', ruleId: 'meeting_lead', urgency: 'normal', title: 'Standup in 10 minutes', body: 'Room 4',
    actions: [{ id: 'dismiss', label: 'Dismiss', kind: 'dismiss' }], createdAt: 1,
  };

  it('a nudge copies its title and body', () => {
    expect(nudgeCopyText(nudge)).toBe('Standup in 10 minutes\nRoom 4');
    expect(nudgeCopyText({ ...nudge, body: '' })).toBe('Standup in 10 minutes');
  });

  it('a nudge copies the text of the card it carries', () => {
    expect(nudgeCopyText({ ...nudge, card: news })).toBe(['Standup in 10 minutes', 'Room 4', 'A (s)\nhttps://x/a\nB (s)\nhttps://x/b\nC (s)\nhttps://x/c'].join('\n'));
  });
});

