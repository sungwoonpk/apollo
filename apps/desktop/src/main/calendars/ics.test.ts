import { describe, expect, it } from 'vitest';
import { DateTime } from 'luxon';
import { parseIcs } from './ics';

const wrap = (body: string, head = ''): string => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\n${head}${body}END:VCALENDAR\r\n`;
const ev = (lines: string): string => `BEGIN:VEVENT\r\n${lines}\r\nEND:VEVENT\r\n`;

describe('parseIcs', () => {
  it('reads a timed event in a named zone', () => {
    const { events } = parseIcs(
      wrap(ev('UID:a1\r\nSUMMARY:Design review\r\nDTSTART;TZID=America/New_York:20261215T100000\r\nDTEND;TZID=America/New_York:20261215T110000\r\nLOCATION:Room 4')),
      'UTC',
    );
    expect(events).toHaveLength(1);
    const e = events[0]!;
    expect(e).toMatchObject({ uid: 'a1', title: 'Design review', tz: 'America/New_York', allDay: false, location: 'Room 4', rrule: null });
    expect(e.startTs).toBe(DateTime.fromISO('2026-12-15T10:00:00', { zone: 'America/New_York' }).toMillis());
    expect(e.endTs).toBe(DateTime.fromISO('2026-12-15T11:00:00', { zone: 'America/New_York' }).toMillis());
  });

  it('reads a UTC time and a floating time', () => {
    const { events } = parseIcs(
      wrap(ev('UID:u\r\nSUMMARY:Utc\r\nDTSTART:20261215T150000Z') + ev('UID:f\r\nSUMMARY:Floating\r\nDTSTART:20261215T090000')),
      'Asia/Seoul',
    );
    expect(events[0]).toMatchObject({ tz: 'UTC', startTs: Date.UTC(2026, 11, 15, 15) });
    expect(events[1]).toMatchObject({ tz: 'Asia/Seoul', startTs: DateTime.fromISO('2026-12-15T09:00:00', { zone: 'Asia/Seoul' }).toMillis() });
  });

  it('reads an all-day event with an exclusive end', () => {
    const { events } = parseIcs(wrap(ev('UID:d\r\nSUMMARY:Holiday\r\nDTSTART;VALUE=DATE:20261225\r\nDTEND;VALUE=DATE:20261226')), 'UTC');
    expect(events[0]).toMatchObject({ allDay: true, startTs: Date.UTC(2026, 11, 25), endTs: Date.UTC(2026, 11, 26) });
  });

  it('gives a one-day all-day event with no end a one-day end', () => {
    const { events } = parseIcs(wrap(ev('UID:d\r\nSUMMARY:Holiday\r\nDTSTART;VALUE=DATE:20261225')), 'UTC');
    expect(events[0]!.endTs).toBe(Date.UTC(2026, 11, 26));
  });

  it('uses DURATION when there is no end', () => {
    const { events } = parseIcs(wrap(ev('UID:x\r\nSUMMARY:Call\r\nDTSTART:20261215T150000Z\r\nDURATION:PT1H30M')), 'UTC');
    expect(events[0]!.endTs).toBe(Date.UTC(2026, 11, 15, 16, 30));
  });

  it('unfolds long lines and unescapes text', () => {
    const { events } = parseIcs(
      wrap(ev('UID:t\r\nSUMMARY:Lunch\\, with\r\n  Sam\r\nDESCRIPTION:Line one\\nLine two\\; done\r\nDTSTART:20261215T150000Z')),
      'UTC',
    );
    expect(events[0]!.title).toBe('Lunch, with Sam');
    expect(events[0]!.notes).toBe('Line one\nLine two; done');
  });

  it('keeps a repeat rule and the days it skips', () => {
    const { events } = parseIcs(
      wrap(ev('UID:r\r\nSUMMARY:Standup\r\nDTSTART;TZID=America/New_York:20261207T093000\r\nRRULE:FREQ=WEEKLY;BYDAY=MO\r\nEXDATE;TZID=America/New_York:20261214T093000,20261221T093000')),
      'UTC',
    );
    expect(events[0]!.rrule).toBe('FREQ=WEEKLY;BYDAY=MO');
    expect(events[0]!.exdates).toEqual(['2026-12-14', '2026-12-21']);
  });

  it('drops a repeat rule it cannot read, keeping the event', () => {
    const { events } = parseIcs(wrap(ev('UID:r\r\nSUMMARY:Odd\r\nDTSTART:20261215T150000Z\r\nRRULE:NOT=A=RULE')), 'UTC');
    expect(events).toHaveLength(1);
    expect(events[0]!.rrule).toBeNull();
  });

  it('marks a changed single occurrence with the day it replaces', () => {
    const { events } = parseIcs(
      wrap(
        ev('UID:r\r\nSUMMARY:Standup\r\nDTSTART;TZID=America/New_York:20261207T093000\r\nRRULE:FREQ=WEEKLY;BYDAY=MO') +
          ev('UID:r\r\nRECURRENCE-ID;TZID=America/New_York:20261214T093000\r\nSUMMARY:Standup (moved)\r\nDTSTART;TZID=America/New_York:20261214T130000'),
      ),
      'UTC',
    );
    expect(events).toHaveLength(2);
    expect(events[1]).toMatchObject({ uid: 'r', recurrenceDay: '2026-12-14', rrule: null, title: 'Standup (moved)' });
  });

  it('skips cancelled events, events with no start, and alarms inside an event', () => {
    const { events } = parseIcs(
      wrap(
        ev('UID:c\r\nSTATUS:CANCELLED\r\nSUMMARY:Gone\r\nDTSTART:20261215T150000Z') +
          ev('UID:n\r\nSUMMARY:No start') +
          ev('UID:k\r\nSUMMARY:Keep\r\nDTSTART:20261215T150000Z\r\nBEGIN:VALARM\r\nACTION:DISPLAY\r\nSUMMARY:Alarm text\r\nEND:VALARM'),
      ),
      'UTC',
    );
    expect(events.map((e) => e.title)).toEqual(['Keep']);
  });

  it('falls back to the calendar zone for a zone name it does not know', () => {
    const { events } = parseIcs(wrap(ev('UID:w\r\nSUMMARY:Win\r\nDTSTART;TZID=Eastern Standard Time:20261215T090000'), 'X-WR-TIMEZONE:Europe/Paris\r\n'), 'UTC');
    expect(events[0]!.tz).toBe('Europe/Paris');
  });

  it('reads the calendar name', () => {
    expect(parseIcs(wrap('', 'X-WR-CALNAME:Team Calendar\r\n'), 'UTC').name).toBe('Team Calendar');
    expect(parseIcs(wrap(''), 'UTC').name).toBeNull();
  });
});
