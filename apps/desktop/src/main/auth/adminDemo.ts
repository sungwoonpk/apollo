import { DateTime } from 'luxon';
import { CALENDAR_PALETTE, type InvokeReq, type InvokeRes } from '@apollo/shared';

/** The handler channels the sample data is made through, the same ones the app's own screens use. */
type Call = <C extends 'events.create' | 'calendars.crud' | 'notes.save' | 'notes.pin' | 'notes.move' | 'noteFolders.create' | 'notes.list' | 'noteFolders.list' | 'todos.tree' | 'todos.loose' | 'todos.createFolder' | 'todos.createList' | 'todos.addItem' | 'todos.setItem' | 'todos.updateItem'>(
  channel: C,
  req: InvokeReq<C>,
) => Promise<InvokeRes<C>>;

const at = (day: DateTime, hhmm: string): string => `${day.toISODate()}T${hhmm}`;

/**
 * Fills the account made for working on Apollo with the kind of life Apollo is
 * for: a week of events, notes in folders, and To Do files with priorities and
 * due dates. Dates are relative to `now`, so it always looks current.
 * Only when there is nothing yet, so signing in again never doubles it.
 * Returns whether anything was added.
 */
export async function seedAdminDemo(call: Call, now: DateTime = DateTime.now()): Promise<boolean> {
  const [notes, noteFolders, tree, loose] = await Promise.all([call('notes.list', { limit: 1 }), call('noteFolders.list', {}), call('todos.tree', {}), call('todos.loose', {})]);
  if (notes.length > 0 || noteFolders.length > 0 || tree.length > 0 || loose.length > 0) return false;

  const today = now.startOf('day');
  const day = (n: number): DateTime => today.plus({ days: n });
  const iso = (n: number): string => day(n).toISODate() ?? '';
  // Days until the next Wednesday (today counts), for the weekly class.
  const untilWednesday = (3 - today.weekday + 7) % 7;
  // The coming Saturday, for the weekend trip.
  const saturday = today.plus({ days: (6 - today.weekday + 7) % 7 || 7 });

  // ---- Notes ----
  const trips = await call('noteFolders.create', { name: 'Trips' });
  const work = await call('noteFolders.create', { name: 'Work' });
  const note = async (content: string, folderId?: string, pinned = false): Promise<void> => {
    const saved = await call('notes.save', { content });
    if (folderId) await call('notes.move', { id: saved.id, folderId });
    if (pinned) await call('notes.pin', { id: saved.id, pinned: true });
  };
  await note('Chicago weekend\n\nTrain leaves Friday at 6:15 PM.\nHotel near the lake, checking in Saturday.\nDinner reservation Saturday at 7.\nArchitecture boat tour, Sunday morning.', trips.id);
  await note('Packing list\n\nCharger, passport, rain jacket.\nComfortable walking shoes.\nCamera and a spare battery.', trips.id);
  await note('Launch plan\n\nGoal: ship to the first 50 testers by the end of next week.\n\nWeek 1: finish sign-in, polish onboarding.\nWeek 2: invite testers, collect feedback.\nOpen question: do we need a waitlist?', work.id);
  await note('Design review notes\n\nKeep the home screen calm: fewer cards, clearer headings.\nUse the same round check everywhere.\nFollow up with Priya about the empty states.', work.id);
  await note('Welcome to Apollo\n\nThis is a sample account for trying things out. Ask Apollo what is on your calendar, what is due, or to add a note, and it answers from what is here.', undefined, true);
  await note('Reading list\n\nThe Design of Everyday Things\nA Philosophy of Software Design\nShape Up');
  await note('Gift ideas\n\nMom: a good umbrella.\nJamie: concert tickets.\nPriya: a plant for the new desk.');

  // ---- To Do ----
  const todoFolders = { work: await call('todos.createFolder', { name: 'Work' }), personal: await call('todos.createFolder', { name: 'Personal' }), school: await call('todos.createFolder', { name: 'School' }) };
  const launch = await call('todos.createList', { folderId: todoFolders.work.id, name: 'Launch' });
  const hiring = await call('todos.createList', { folderId: todoFolders.work.id, name: 'Hiring' });
  const groceries = await call('todos.createList', { folderId: todoFolders.personal.id, name: 'Groceries' });
  const home = await call('todos.createList', { folderId: todoFolders.personal.id, name: 'Home projects' });
  const course = await call('todos.createList', { folderId: todoFolders.school.id, name: 'Algorithms course' });
  const errands = await call('todos.createList', { name: 'Errands' });

  type Item = { text: string; priority?: 1 | 2 | 3 | 4 | 5; due?: string; done?: boolean };
  const fill = async (listId: string, items: Item[]): Promise<void> => {
    for (const [index, it] of items.entries()) {
      await call('todos.addItem', { listId, text: it.text, ...(it.priority ? { priority: it.priority } : {}), ...(it.due ? { due: it.due } : {}) });
      if (it.done) await call('todos.setItem', { listId, index, checked: true });
    }
  };
  await fill(launch.id, [
    { text: 'Write the release notes', priority: 1, due: iso(1) },
    { text: 'Check the sign-in screens', priority: 2, due: iso(3) },
    { text: 'Book the launch room', priority: 3, due: iso(5) },
    { text: 'Order team lunch', due: iso(8) },
    { text: 'Send the beta invite', done: true },
  ]);
  await fill(hiring.id, [
    { text: 'Review two portfolios', priority: 2, due: iso(2) },
    { text: 'Schedule the final interview', priority: 3 },
    { text: 'Send the offer letter', due: iso(10) },
  ]);
  await fill(groceries.id, [
    { text: 'Oat milk', due: iso(0) },
    { text: 'Eggs' },
    { text: 'Spinach and tomatoes' },
    { text: 'Coffee beans', done: true },
  ]);
  await fill(home.id, [
    { text: 'Fix the leaking kitchen tap', priority: 2, due: iso(4) },
    { text: 'Replace the hallway light bulb', priority: 4 },
    { text: 'Back up the photos', priority: 5 },
  ]);
  await fill(course.id, [
    { text: 'Finish problem set 4', priority: 1, due: iso(2) },
    { text: 'Read chapter 7', priority: 3, due: iso(6) },
    { text: 'Email the professor about office hours' },
    { text: 'Submit the project proposal', done: true },
  ]);
  await fill(errands.id, [
    { text: 'Post office: return the package', due: iso(1) },
    { text: 'Pick up the dry cleaning', due: iso(3) },
    { text: 'Renew the library card' },
  ]);
  // ---- Calendar ----
  // Last on purpose: the emptiness check above does not look at events, so if anything
  // above failed part-way, the notes and folders already made keep a second sign-in from starting over.
  // One calendar per part of life, each with its own color, so the week reads at a glance.
  // Personal is the calendar every account starts with (blue), so it is left as it is.
  const makeCalendar = async (name: string, color: string | undefined): Promise<string | undefined> => (await call('calendars.crud', { op: 'create', name, ...(color ? { color } : {}) })).id;
  const workCal = await makeCalendar('Work', CALENDAR_PALETTE[2]); // purple
  const healthCal = await makeCalendar('Health', CALENDAR_PALETTE[1]); // green
  const travelCal = await makeCalendar('Travel', CALENDAR_PALETTE[3]); // orange
  const inCal = (id: string | undefined): { calendarId?: string } => (id ? { calendarId: id } : {});
  const events: Array<InvokeReq<'events.create'>> = [
    { title: 'Team standup', ...inCal(workCal), startIso: at(day(0), '09:30'), endIso: at(day(0), '09:45'), tz: 'LOCAL', rrule: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', location: 'Zoom' },
    { title: 'Design review', ...inCal(workCal), startIso: at(day(0), '14:00'), endIso: at(day(0), '15:00'), tz: 'LOCAL', location: 'Room 4B', reminderMin: 10 },
    { title: 'Lunch with Jamie', startIso: at(day(1), '12:30'), endIso: at(day(1), '13:30'), tz: 'LOCAL', location: 'Cafe Rialto' },
    { title: '1:1 with Priya', ...inCal(workCal), startIso: at(day(2), '11:00'), endIso: at(day(2), '11:30'), tz: 'LOCAL', reminderMin: 15 },
    { title: 'Yoga class', ...inCal(healthCal), startIso: at(day(untilWednesday), '18:30'), endIso: at(day(untilWednesday), '19:30'), tz: 'LOCAL', rrule: 'FREQ=WEEKLY;BYDAY=WE', location: 'Riverside Studio' },
    { title: 'Dentist appointment', ...inCal(healthCal), startIso: at(day(3), '16:00'), endIso: at(day(3), '17:00'), tz: 'LOCAL', location: 'Maple Dental', reminderMin: 60 },
    { title: 'Weekend in Chicago', ...inCal(travelCal), startIso: at(saturday, '00:00'), endIso: at(saturday.plus({ days: 2 }), '00:00'), tz: 'LOCAL', allDay: true },
    { title: 'Launch day', ...inCal(workCal), startIso: at(day(9), '00:00'), endIso: at(day(10), '00:00'), tz: 'LOCAL', allDay: true },
    { title: 'Team offsite planning', ...inCal(workCal), startIso: at(day(-1), '10:00'), endIso: at(day(-1), '11:30'), tz: 'LOCAL' },
  ];
  for (const ev of events) await call('events.create', ev);
  return true;
}
