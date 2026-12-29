import * as chrono from 'chrono-node';
import { DateTime } from 'luxon';
import { fmtDateTime } from '@apollo/shared';
import { type LlmStreamRequest } from './llm';
import { type FakeStep } from './llmFake';
import { resolveTime } from './timeResolver';

/**
 * Everyday requests understood without any model: timers aside (the fast path
 * has those), events, reminders, notes, list items, quick math, unit
 * conversions, world clocks and questions about the day. Each becomes one call
 * to the real tool. Shared by demo mode and the offline assistant.
 */

const EVENT_WORD = /\b(meeting|lunch|dinner|breakfast|standup|call|appointment|dentist|review|event|coffee|sync|interview|class|session)\b/i;
const CREATE_VERB = /\b(schedule|book|add|create|set up|put)\b/i;
const QUESTION = /^\s*(what|what's|whats|show|when|do i|anything|how)\b|\?\s*$/i;
/** Changing or removing an event needs to find it first; that is the model's job. */
const CHANGE_VERB = /\b(cancel|delete|remove|move|reschedule|change|push|update|rename)\b/i;
/** The word as typed in a hurry too: calender, calander, calandar, schedual. */
const CAL = 'cal[ae]nd[ae]r';
const CALENDAR_ASK = new RegExp(`\\b(${CAL}|schedu[a-z]*|agenda|plans?|busy|meetings?|events?|do i have)\\b`, 'i');
const ON_CALENDAR = new RegExp(`\\b(?:on|to|in)\\s+(?:my\\s+)?${CAL}\\b`, 'gi');

/** Time words the resolver understands that chrono does not report as a phrase. */
const TIME_WORDS =
  /\b(?:tonight|this (?:evening|afternoon|weekend)|in the morning|end of (?:the )?day|eod|in a bit|later|beginning of next month|every (?:weekday|day|monday|tuesday|wednesday|thursday|friday|saturday|sunday)s?(?: at \d{1,2}(?::\d{2})?\s*(?:am|pm)?)?|in (?:\d+|an?) ?(?:seconds?|secs?|minutes?|mins?|hours?|hrs?))\b/gi;

function lastUserText(req: LlmStreamRequest): string {
  const last = req.messages.at(-1);
  if (!last || last.role !== 'user') return '';
  return last.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join(' ').trim();
}

export function toolResults(req: LlmStreamRequest): Array<{ content: string; isError: boolean }> {
  const last = req.messages.at(-1);
  if (!last || last.role !== 'user') return [];
  return last.content.flatMap((b) => (b.type === 'tool_result' ? [{ content: b.content, isError: b.is_error === true }] : []));
}

/** Local time without an offset; the tools read it in the person's own time zone. */
const iso = (d: DateTime): string => d.toISO({ suppressMilliseconds: true, includeOffset: false }) ?? '';

const capitalize = (s: string): string => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

/**
 * The time a request names, read by the same resolver as Quick Capture (C11:
 * "at 3" is 3 PM, "tonight" is 9 PM, "next friday" skips the coming one), and
 * the words left once the time is taken out.
 */
function timeIn(text: string, now: DateTime): { start: DateTime; rrule?: string; rest: string } | null {
  const tz = now.zoneName ?? 'UTC';
  const found = resolveTime(text, { now: now.toJSDate(), tz });
  if (!found) return null;
  let rest = text.replace(TIME_WORDS, ' ');
  for (const r of chrono.parse(rest, { instant: now.toJSDate(), timezone: tz }, { forwardDate: true })) rest = rest.replace(r.text, ' ');
  return {
    start: DateTime.fromISO(found.iso, { setZone: true }),
    ...(found.rrule ? { rrule: found.rrule } : {}),
    rest: rest.replace(/\s{2,}/g, ' ').trim(),
  };
}

/** "a 2 hour meeting" lasts two hours; anything else, one. */
function lengthOf(text: string): { minutes: number; rest: string } {
  const hours = /\b(?:an?\s+)?(\d+(?:\.\d+)?)[- ]?(?:hours?|hrs?)\b(?:\s+long)?/i.exec(text);
  if (hours?.[1]) return { minutes: Math.round(Number(hours[1]) * 60), rest: text.replace(hours[0], ' ') };
  const mins = /\b(?:an?\s+)?(\d+)[- ]?(?:minutes?|mins?)\b(?:\s+long)?/i.exec(text);
  if (mins?.[1]) return { minutes: Number(mins[1]), rest: text.replace(mins[0], ' ') };
  return { minutes: 60, rest: text };
}

/** "put dentist on my calendar", "schedule team standup", "a meeting titled roadmap review". */
function titleFrom(rest: string): string {
  const titled = /\b(?:titled|called|named)\s+(.+)$/i.exec(rest);
  if (titled?.[1]) return capitalize(titled[1].replace(/[.!?]+$/, '').trim());
  const t = rest
    .replace(ON_CALENDAR, ' ')
    .replace(/^\s*(please\s+)?(schedule|book|add|create|set up|put)\b\s*/i, '')
    .replace(/^\s*(a|an|my|the)\s+/i, '')
    .replace(/\s+(?:on|at|for)\s*$/i, '')
    .replace(/[.!?,]+$/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return capitalize(t || 'Event');
}

/**
 * Tool text names times as ISO for the model ("at 2026-07-12T15:00:00"); said to a
 * person they read "at Sun, Jul 12, 3:00 PM". Times without an offset are wall-clock
 * times, so they are read and written in one zone to stay as they are.
 */
function readableTimes(line: string): string {
  return line.replace(/\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?/g, (stamp) => {
    const at = DateTime.fromISO(stamp, { zone: 'UTC', setZone: /Z|[+-]\d{2}:\d{2}$/.test(stamp) });
    return at.isValid ? fmtDateTime(at.toMillis(), { tz: at.zoneName ?? 'UTC' }) : stamp;
  });
}

/** What to say once the tools a rule picked have run. */
export function ruleClosing(results: Array<{ content: string; isError: boolean }>): FakeStep {
  const first = results[0];
  if (!first) return { text: 'Done.' };
  if (first.isError || first.content.startsWith('ERROR')) return { text: 'That did not work. Try rephrasing it.' };
  if (/^\d+\.\s/.test(first.content)) return { text: 'Here is what I found.' };
  // Tool text carries notes meant for the model ("WARNING ..."); never show them.
  const line = (first.content.split('\n')[0] ?? '').replace(/\s*WARNING\b.*$/, '').trim();
  // A list result ("1 event:" or "No events.") is shown as a card; do not echo its header.
  if (line.endsWith(':')) return { text: 'Here is your day.' };
  if (/^it's\b/i.test(line)) return { text: line };
  if (/^no\b/i.test(line)) return { text: 'Nothing on the calendar for that day.' };
  return { text: line ? `Done. ${readableTimes(line)}` : 'Done.' };
}

/**
 * The tool call for a request the rules understand, or null. Only the first
 * round of a turn: once the tools have run, `ruleClosing` says how it went.
 * When unsure it returns null, so a model, if there is one, gets the request.
 */
export function ruleStep(req: LlmStreamRequest, now: DateTime): FakeStep | null {
  const text = lastUserText(req);
  if (!text) return null;

  const note = /^\s*(?:note|jot(?: down)?)\b[:\s-]*(.+)$/i.exec(text);
  if (note?.[1]) return { toolUses: [{ name: 'note.save', input: { content: note[1].trim() } }] };

  const listItem = /^\s*(?:add|put)\s+(.+?)\s+(?:to|on)\s+(?:my\s+)?(?:list|todo(?:s)?|shopping list)\b/i.exec(text)
    ?? /^\s*todo\b[:\s-]*(.+)$/i.exec(text);
  if (listItem?.[1]) return { toolUses: [{ name: 'note.appendChecklistItem', input: { item: listItem[1].trim() } }] };

  // "remind me what we said" asks to recall something, not to set a reminder.
  const reminder = /^\s*(?:please\s+)?(?:remind me|set (?:a|an|me a) reminder|add a reminder)\b\s*(.*)$/i.exec(text);
  if (reminder && !/^\s*(?:what|about|of|how|who|where|why)\b/i.test(reminder[1] ?? '')) {
    const when = timeIn(reminder[1] ?? '', now);
    if (when) {
      const what = when.rest.replace(/^(?:to|that|for)\s+/i, '').replace(/\s+(?:to|at|on)\s*$/i, '').replace(/[.!?]+$/, '').trim();
      return {
        toolUses: [{
          name: 'reminder.create',
          input: { text: capitalize(what || 'Reminder'), dueIso: iso(when.start), tz: 'LOCAL', ...(when.rrule ? { rrule: when.rrule } : {}) },
        }],
      };
    }
  }

  const world = /^\s*(?:what(?:'s| is)?\s+(?:the\s+)?time|what time is it)\s+(?:is it\s+)?in\s+(.+?)[?.!]*\s*$/i.exec(text);
  if (world?.[1]) return { toolUses: [{ name: 'time.world', input: { place: world[1].trim() } }] };

  const conv = /^\s*(?:convert\s+|how (?:many|much) is\s+|what(?:'s| is)\s+)?(-?\d+(?:\.\d+)?)\s*([a-z°/ ]+?)\s+(?:to|in|into)\s+([a-z°/ ]+?)[?.!]*\s*$/i.exec(text);
  if (conv?.[1] && conv[2] && conv[3]) {
    return { toolUses: [{ name: 'convert.units', input: { value: Number(conv[1]), from: conv[2].trim(), to: conv[3].trim() } }] };
  }

  const calc = /^\s*(?:what(?:'s| is)|calculate|compute|how much is)\s+(.+?)[?.!]*\s*$/i.exec(text);
  if (calc?.[1] && /\d/.test(calc[1]) && /^[\d\s.,+\-*/x×÷%^()]+$|%\s*of\s|\bplus\b|\bminus\b|\btimes\b|\bdivided by\b|square root/i.test(calc[1])) {
    return { toolUses: [{ name: 'math.calculate', input: { expression: calc[1].trim() } }] };
  }

  if (QUESTION.test(text) && CALENDAR_ASK.test(text) && !/\b(weather|forecast|rain|news|list|remember|said|say|reminders?|timers?|alarms?|emails?|mail|notes?|to-?dos?)\b/i.test(text)) {
    const named = /\b(today|tonight|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.test(text) ? timeIn(text, now) : null;
    const day = named?.start ?? now;
    return { toolUses: [{ name: 'calendar.list', input: { startIso: iso(day.startOf('day')), endIso: iso(day.endOf('day')) } }] };
  }

  const toCalendar = new RegExp(ON_CALENDAR.source, 'i').test(text);
  if (!QUESTION.test(text) && !CHANGE_VERB.test(text) && !/\bremind/i.test(text) && (EVENT_WORD.test(text) || toCalendar) && (CREATE_VERB.test(text) || toCalendar)) {
    // The length comes out first: chrono would read "a 2 hour meeting" as part of the time.
    const { minutes, rest: withoutLength } = lengthOf(text);
    const when = timeIn(withoutLength, now);
    if (when) {
      const rest = when.rest;
      return {
        toolUses: [{
          name: 'calendar.create',
          input: {
            title: titleFrom(rest),
            startIso: iso(when.start),
            endIso: iso(when.start.plus({ minutes })),
            tz: 'LOCAL',
            ...(when.rrule ? { rrule: when.rrule } : {}),
          },
        }],
      };
    }
  }

  return null;
}
