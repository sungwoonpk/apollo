import { type Settings } from '@apollo/shared';

/**
 * I7 who may write where. A calendar is read-only when the Google account can
 * only read it, or when sync itself is set to read-only: a local edit there
 * would never reach Google.
 */
export function isReadOnlyCalendar(settings: Settings, calendarId: string): boolean {
  const cal = settings.calendars.active.find((c) => c.id === calendarId);
  return cal?.readOnly === true || (calendarId.startsWith('google:') && settings.googleCalendar.direction === 'read-only');
}

/** True for a calendar whose local changes are pushed to Google. */
export function isPushable(settings: Settings, calendarId: string): boolean {
  const g = settings.googleCalendar;
  return g.enabled && g.syncedCalendarIds.includes(calendarId) && !isReadOnlyCalendar(settings, calendarId);
}
