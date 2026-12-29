import { DateTime } from 'luxon';
import { describe, expect, it } from 'vitest';
import type { LlmStreamRequest } from './llm';
import { ruleClosing, ruleStep } from './offlineRules';

// Saturday 2026-07-11 10:00 in Los Angeles, the C11 reference time.
const NOW = DateTime.fromObject({ year: 2026, month: 7, day: 11, hour: 10 }, { zone: 'America/Los_Angeles' });

function step(text: string) {
  const req = { system: '', tools: [], maxTokens: 100, onText: () => {}, messages: [{ role: 'user', content: [{ type: 'text', text }] }] } as LlmStreamRequest;
  const s = ruleStep(req, NOW);
  return s && typeof s !== 'function' ? s.toolUses?.[0] ?? null : null;
}

describe('offline rules: events', () => {
  it.each([
    ['put dentist on my calendar tomorrow at 3', { title: 'Dentist', startIso: '2026-07-12T15:00:00', endIso: '2026-07-12T16:00:00' }],
    ['put dentist on my calender tomorrow at 3', { title: 'Dentist', startIso: '2026-07-12T15:00:00' }],
    ['book lunch with sarah next friday at noon', { title: 'Lunch with sarah', startIso: '2026-07-24T12:00:00' }],
    ['add a 2 hour meeting wednesday at 2pm titled roadmap review', { title: 'Roadmap review', startIso: '2026-07-15T14:00:00', endIso: '2026-07-15T16:00:00' }],
    ['schedule standup every weekday at 9:30am', { title: 'Standup', startIso: '2026-07-13T09:30:00', rrule: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR' }],
  ])('%s', (text, input) => {
    expect(step(text)).toMatchObject({ name: 'calendar.create', input });
  });

  it('leaves changes, questions and timeless requests to a model', () => {
    expect(step('move my dentist appointment to friday at 3pm')).toBeNull();
    expect(step("cancel friday's occurrence of my standup but keep the series")).toBeNull();
    expect(step('schedule a meeting')).toBeNull();
  });
});

describe('offline rules: reminders', () => {
  it.each([
    ['remind me to take out the trash tonight', 'Take out the trash', '2026-07-11T21:00:00'],
    ['remind me to call mom in an hour', 'Call mom', '2026-07-11T11:00:00'],
    ['remind me tomorrow at 3 to send the invoice', 'Send the invoice', '2026-07-12T15:00:00'],
    ['set a reminder to call mom at 6pm', 'Call mom', '2026-07-11T18:00:00'],
  ])('%s', (text, what, dueIso) => {
    expect(step(text)).toMatchObject({ name: 'reminder.create', input: { text: what, dueIso } });
  });

  it('does not read "remind me what we said" as a reminder', () => {
    expect(step('remind me what we discussed about the budget earlier')).toBeNull();
  });
});

describe('offline rules: questions', () => {
  it('lists the day asked about', () => {
    expect(step("what's on my calendar tomorrow")).toMatchObject({ name: 'calendar.list', input: { startIso: '2026-07-12T00:00:00' } });
    expect(step('what meetings do I have today?')).toMatchObject({ name: 'calendar.list', input: { startIso: '2026-07-11T00:00:00' } });
    // Typed in a hurry.
    expect(step("what's on my calender")).toMatchObject({ name: 'calendar.list', input: { startIso: '2026-07-11T00:00:00' } });
    expect(step("what's on my calander tomorrow")).toMatchObject({ name: 'calendar.list', input: { startIso: '2026-07-12T00:00:00' } });
  });

  it('does not take a weather or list question for the calendar', () => {
    expect(step("what's tomorrow's forecast")).toBeNull();
    expect(step("what's on my list?")).toBeNull();
    expect(step('what reminders do I have')).toBeNull();
    expect(step('rename my roadmap review meeting to product sync')).toBeNull();
  });
});

describe('offline rules: the reply', () => {
  it('reads times out the way a person says them', () => {
    const r = ruleClosing([{ content: 'Reminder set: "Send the invoice" at 2026-07-12T15:00:00.', isError: false }]);
    expect(typeof r !== 'function' && r.text).toMatch(/^Done\. Reminder set: "Send the invoice" at Sun, Jul 12.*3:00\s?PM\.$/);
  });
});
