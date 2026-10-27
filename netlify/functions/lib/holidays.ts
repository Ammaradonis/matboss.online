import Holidays from 'date-holidays';
import holidayDataPackage from 'date-holidays/package.json';
import { getZonedParts, zonedTimeToDate } from '../../../src/lib/zonedTime';
import type { HolidayCalendarConfig, HolidayType, NotificationSettings } from '../../../src/lib/notificationModel';
import { alertsByKey, notifyAdmin, type AdminAlert } from './admin-alerts';

// Holiday reminders on the admin's phone, for each holiday calendar in the
// notification settings: a set number of days before each holiday, at a set
// time in the calendar's own time zone. A calendar can skip Sundays (no reminder
// for a holiday on a Sunday, nothing sent on a Sunday) and stop at an end date.
//
// The default calendar is Vienna, until New Year's Day 2028: Austria's thirteen
// statutory days off (§ 7 Abs. 2 Arbeitsruhegesetz) plus St. Leopold's Day, the
// state holiday (schools close; not a statutory day off).
//
// Dates come from the date-holidays library (maintained open data, updated with
// each release), so a correction arrives with a dependency update; reminders are
// keyed by calendar, date and holiday, so a refresh never sends one twice.
// Austrian holidays use the names on wien.gv.at.

export const HOLIDAY_DATA = { name: 'date-holidays', version: holidayDataPackage.version as string };

const DAY_MS = 86_400_000;
const LOOKAHEAD_DAYS = 400;

export interface CalendarHoliday {
  calendarId: string;
  date: string; // YYYY-MM-DD
  name: string;
  localName: string;
  type: HolidayType;
  statutory: boolean;
  note: string | null;
  sourceUrl: string;
}

export interface HolidayReminder extends CalendarHoliday {
  key: string;
  remindOn: string; // YYYY-MM-DD
  sunday: boolean;
}

// [English, Austrian German], by the holiday data's rule.
const AUSTRIAN_NAMES: Record<string, [string, string]> = {
  '01-01': ["New Year's Day", 'Neujahr'],
  '01-06': ['Epiphany', 'Heilige Drei Könige'],
  'easter 1': ['Easter Monday', 'Ostermontag'],
  '05-01': ['Labour Day', 'Staatsfeiertag'],
  'easter 39': ['Ascension Day', 'Christi Himmelfahrt'],
  'easter 50': ['Whit Monday', 'Pfingstmontag'],
  'easter 60': ['Corpus Christi', 'Fronleichnam'],
  '08-15': ['Assumption Day', 'Mariä Himmelfahrt'],
  '10-26': ['National Day', 'Nationalfeiertag'],
  '11-01': ["All Saints' Day", 'Allerheiligen'],
  '11-15': ["St. Leopold's Day", 'Leopolditag'],
  '12-08': ['Immaculate Conception', 'Mariä Empfängnis'],
  '12-24 14:00 if sunday then 00:00': ['Christmas Eve', 'Heiliger Abend'],
  '12-25': ['Christmas Day', 'Christtag'],
  '12-26': ["St. Stephen's Day", 'Stefanitag'],
  '12-31 14:00 if sunday then 00:00': ["New Year's Eve", 'Silvester'],
};

const LIBRARY_SOURCE = 'https://github.com/commenthol/date-holidays';
const SOURCES: Record<string, string> = { 'AT-9': 'https://www.wien.gv.at/amtshelfer/feiertage/' };

const NOTES: Record<HolidayType, string | null> = {
  public: null,
  optional: 'Not a statutory day off',
  bank: 'Bank holiday; not a statutory day off',
  school: 'School holiday',
  observance: 'Observance; not a day off',
};

const dayStart = (date: string) => Date.parse(`${date}T00:00:00Z`);
const addDays = (date: string, days: number) => new Date(dayStart(date) + days * DAY_MS).toISOString().slice(0, 10);
const isSunday = (date: string) => new Date(dayStart(date)).getUTCDay() === 0;
const slug = (text: string) => text.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

const engines = new Map<string, Holidays>();
function engine(calendar: HolidayCalendarConfig): Holidays {
  let hd = engines.get(calendar.id);
  if (!hd) {
    hd = calendar.region ? new Holidays(calendar.country, calendar.region) : new Holidays(calendar.country);
    engines.set(calendar.id, hd);
  }
  return hd;
}

/** The calendar's own time zone: reminders go out at its local send time. */
export function calendarTimeZone(calendar: HolidayCalendarConfig): string {
  return engine(calendar).getTimezones()?.[0] ?? 'UTC';
}

/** The holidays of `year` in the calendar, filtered to the kinds it includes, in date order. */
export function calendarHolidays(calendar: HolidayCalendarConfig, year: number): CalendarHoliday[] {
  const hd = engine(calendar);
  const local = hd.getLanguages()?.[0] ?? 'en';
  const english = hd.getHolidays(year, 'en') ?? [];
  const localNames = new Map((hd.getHolidays(year, local) ?? []).map((h) => [`${h.date}|${h.rule}`, h.name]));
  const austrian = calendar.country === 'AT';
  const byKey = new Map<string, CalendarHoliday>();
  for (const holiday of english) {
    if (!calendar.types.includes(holiday.type as HolidayType)) continue;
    const date = holiday.date.slice(0, 10);
    const names = austrian ? AUSTRIAN_NAMES[holiday.rule] : undefined;
    const name = names?.[0] ?? holiday.name;
    const localName = names?.[1] ?? localNames.get(`${holiday.date}|${holiday.rule}`) ?? holiday.name;
    const type = holiday.type as HolidayType;
    const time = holiday.date.slice(11, 16);
    const note = calendar.id === 'AT-9' && holiday.rule === '11-15'
      ? 'Schools close; not a statutory day off'
      : [NOTES[type], time && time !== '00:00' ? `From ${time}` : null].filter(Boolean).join('; ') || null;
    // Substitute days share a name with the holiday they replace.
    const key = `${date}|${slug(name)}`;
    if (!byKey.has(key)) {
      byKey.set(key, { calendarId: calendar.id, date, name, localName, type, statutory: type === 'public', note,
        sourceUrl: SOURCES[calendar.id] ?? LIBRARY_SOURCE });
    }
  }
  return [...byKey.values()].sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
}

export const reminderKey = (holiday: CalendarHoliday) => `holiday:${holiday.calendarId}:${holiday.date}:${slug(holiday.name)}`;

/**
 * Every holiday from `fromDate` (inclusive) to the calendar's end date (or a
 * little over a year ahead without one), with the day its reminder goes out.
 */
export function holidayReminders(calendar: HolidayCalendarConfig, fromDate: string): HolidayReminder[] {
  const last = calendar.until
    ? [calendar.until, addDays(fromDate, 3 * LOOKAHEAD_DAYS)].sort()[0]
    : addDays(fromDate, LOOKAHEAD_DAYS);
  const reminders: HolidayReminder[] = [];
  for (let year = Number(fromDate.slice(0, 4)); year <= Number(last.slice(0, 4)); year++) {
    for (const holiday of calendarHolidays(calendar, year)) {
      if (holiday.date < fromDate || holiday.date > last) continue;
      reminders.push({ ...holiday, key: reminderKey(holiday), remindOn: addDays(holiday.date, -calendar.daysAhead),
        sunday: calendar.skipSundays && isSunday(holiday.date) });
    }
  }
  return reminders;
}

const firstCandidate = (calendar: HolidayCalendarConfig, today: string) => (calendar.daysAhead === 0 ? today : addDays(today, 1));

/**
 * The reminders to send at `now`. Each is due from its send time on its day
 * until its holiday begins, so a missed run reminds late rather than never.
 * The alert key keeps each reminder to one alert.
 */
export function dueHolidayReminders(calendar: HolidayCalendarConfig, now: Date): HolidayReminder[] {
  if (!calendar.enabled) return [];
  const { dateStr: today, time24 } = getZonedParts(now, calendarTimeZone(calendar));
  if (calendar.skipSundays && isSunday(today)) return [];
  return holidayReminders(calendar, firstCandidate(calendar, today)).filter((reminder) => !reminder.sunday
    && (reminder.remindOn < today || (reminder.remindOn === today && time24 >= calendar.sendAt)));
}

const longDate = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
});

function kindTitle(reminder: HolidayReminder, calendar: HolidayCalendarConfig): string {
  if (reminder.type === 'public') return 'Public holiday';
  if (reminder.type === 'optional') return `${calendar.label.split(',')[0].trim()} holiday`;
  if (reminder.type === 'bank') return 'Bank holiday';
  if (reminder.type === 'school') return 'School holiday';
  return 'Observance';
}

export function holidayAlert(reminder: HolidayReminder, calendar: HolidayCalendarConfig, now: Date, showCalendar = false): AdminAlert {
  const zone = calendarTimeZone(calendar);
  const days = Math.round((dayStart(reminder.date) - dayStart(getZonedParts(now, zone).dateStr)) / DAY_MS);
  const when = days === 0 ? 'today' : `in ${days} day${days === 1 ? '' : 's'}`;
  return {
    key: reminder.key,
    kind: 'holiday',
    category: 'holiday',
    severity: 'normal',
    title: `${kindTitle(reminder, calendar)} ${when}`,
    body: `${reminder.name} (${reminder.localName})\n${longDate.format(dayStart(reminder.date))}`
      + (reminder.note ? `\n${reminder.note}` : '') + (showCalendar ? `\n${calendar.label}` : ''),
    verification: 'scheduled',
    source: { name: `${calendar.label} holidays`, url: reminder.sourceUrl },
    effectiveAt: zonedTimeToDate(reminder.date, '00:00', zone),
    expiresAt: zonedTimeToDate(addDays(reminder.date, 1), '00:00', zone),
    details: {
      calendar: calendar.id, date: reminder.date, type: reminder.type, statutory: reminder.statutory,
      data: `${HOLIDAY_DATA.name} ${HOLIDAY_DATA.version}`,
    },
  };
}

/** Pushes every reminder due at `now`. One that reached no device is retried. */
export async function sendDueHolidayReminders(settings: NotificationSettings, now: Date): Promise<{ due: number; retry: number }> {
  const calendars = settings.holidays.filter((calendar) => calendar.enabled);
  let due = 0;
  let retry = 0;
  for (const calendar of calendars) {
    for (const reminder of dueHolidayReminders(calendar, now)) {
      due++;
      if (!(await notifyAdmin(holidayAlert(reminder, calendar, now, calendars.length > 1), now))) retry++;
    }
  }
  return { due, retry };
}

/** The next moment a holiday reminder becomes due, so the engine can sleep until then. */
export function nextHolidayReminderAt(settings: NotificationSettings, now: Date): Date | null {
  let next: Date | null = null;
  for (const calendar of settings.holidays.filter((c) => c.enabled)) {
    const zone = calendarTimeZone(calendar);
    const today = getZonedParts(now, zone).dateStr;
    for (const reminder of holidayReminders(calendar, firstCandidate(calendar, today))) {
      if (reminder.sunday) continue;
      const at = zonedTimeToDate(reminder.remindOn, calendar.sendAt, zone);
      if (at <= now) continue; // already due: sent by the run that finds it
      if (!next || at < next) next = at;
      break;
    }
  }
  return next;
}

/** The coming holidays of every calendar for the admin app, marking the reminders already sent. */
export async function holidayReminderSchedule(settings: NotificationSettings, now = new Date()) {
  const rows = settings.holidays.filter((c) => c.enabled).flatMap((calendar) => {
    const today = getZonedParts(now, calendarTimeZone(calendar)).dateStr;
    return holidayReminders(calendar, addDays(today, 1)).map((reminder) => ({
      ...reminder, calendarLabel: calendar.label, sendAt: calendar.sendAt,
    }));
  });
  const sent = new Map((await alertsByKey(rows.map((row) => row.key))).map((alert) => [alert.alert_key, alert]));
  return rows.sort((a, b) => a.date.localeCompare(b.date)).map((row) => {
    const alert = sent.get(row.key);
    return { ...row, sentAt: alert ? new Date(alert.created_at).toISOString() : null, delivered: alert?.delivered ?? 0 };
  });
}

/** Countries and their states from the holiday data, for the calendar picker. */
export function holidayCountries(): { code: string; name: string }[] {
  const hd = new Holidays();
  return Object.entries(hd.getCountries('en')).map(([code, name]) => ({ code, name })).sort((a, b) => a.name.localeCompare(b.name));
}

export function holidayStates(country: string): { code: string; name: string }[] {
  if (!/^[A-Z]{2}$/.test(country)) return [];
  const states = new Holidays().getStates(country, 'en') ?? {};
  return Object.entries(states).map(([code, name]) => ({ code, name })).sort((a, b) => a.name.localeCompare(b.name));
}

/** The next holidays of a calendar the admin is setting up, before it is saved. */
export function previewCalendar(calendar: HolidayCalendarConfig, now = new Date()) {
  const today = getZonedParts(now, calendarTimeZone(calendar)).dateStr;
  return { timeZone: calendarTimeZone(calendar), holidays: holidayReminders(calendar, today).slice(0, 24) };
}
