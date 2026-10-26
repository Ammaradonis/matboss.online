import { getZonedParts } from '../../../src/lib/zonedTime';
import { alertsByKey, notifyAdmin, type AdminAlert } from './admin-alerts';

// Holiday reminders on the admin's phone: at 09:00 Vienna time, a week before
// each public holiday in Vienna, through New Year's Day 2028. A holiday that
// falls on a Sunday gets no reminder, and nothing is sent on a Sunday.
//
// The holidays are Austria's thirteen statutory days off (§ 7 Abs. 2
// Arbeitsruhegesetz) plus St. Leopold's Day, Vienna's state holiday: schools
// close, but it is not a statutory day off.

const TIME_ZONE = 'Europe/Vienna';
const DAYS_AHEAD = 7;
const SEND_FROM = '09:00';
const LAST_HOLIDAY = '2028-01-01';
const DAY_MS = 86_400_000;

export interface ViennaHoliday {
  date: string; // YYYY-MM-DD
  name: string;
  localName: string;
  statutory: boolean;
}

export interface HolidayReminder extends ViennaHoliday {
  remindOn: string; // YYYY-MM-DD
  sunday: boolean;
}

// [month, day, name, Austrian name]
const FIXED: [number, number, string, string][] = [
  [1, 1, "New Year's Day", 'Neujahr'],
  [1, 6, 'Epiphany', 'Heilige Drei Könige'],
  [5, 1, 'Labour Day', 'Staatsfeiertag'],
  [8, 15, 'Assumption Day', 'Mariä Himmelfahrt'],
  [10, 26, 'National Day', 'Nationalfeiertag'],
  [11, 1, "All Saints' Day", 'Allerheiligen'],
  [12, 8, 'Immaculate Conception', 'Mariä Empfängnis'],
  [12, 25, 'Christmas Day', 'Christtag'],
  [12, 26, "St. Stephen's Day", 'Stefanitag'],
];

// [days after Easter Sunday, name, Austrian name]
const MOVABLE: [number, string, string][] = [
  [1, 'Easter Monday', 'Ostermontag'],
  [39, 'Ascension Day', 'Christi Himmelfahrt'],
  [50, 'Whit Monday', 'Pfingstmontag'],
  [60, 'Corpus Christi', 'Fronleichnam'],
];

const pad = (n: number) => String(n).padStart(2, '0');
const dayStart = (date: string) => Date.parse(`${date}T00:00:00Z`);
const addDays = (date: string, days: number) => new Date(dayStart(date) + days * DAY_MS).toISOString().slice(0, 10);
const isSunday = (date: string) => new Date(dayStart(date)).getUTCDay() === 0;

/** Easter Sunday in the Gregorian calendar (the anonymous algorithm). */
function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return `${year}-${pad(Math.floor(n / 31))}-${pad((n % 31) + 1)}`;
}

/** Public holidays in Vienna in `year`, in date order. */
export function viennaHolidays(year: number): ViennaHoliday[] {
  const easter = easterSunday(year);
  return [
    ...FIXED.map(([month, day, name, localName]) => ({ date: `${year}-${pad(month)}-${pad(day)}`, name, localName, statutory: true })),
    ...MOVABLE.map(([days, name, localName]) => ({ date: addDays(easter, days), name, localName, statutory: true })),
    { date: `${year}-11-15`, name: "St. Leopold's Day", localName: 'Leopolditag', statutory: false },
  ].sort((a, b) => a.date.localeCompare(b.date));
}

/** Every holiday from `fromDate` through New Year's Day 2028, with the day its reminder goes out. */
export function holidayReminders(fromDate: string): HolidayReminder[] {
  const reminders: HolidayReminder[] = [];
  for (let year = Number(fromDate.slice(0, 4)); year <= Number(LAST_HOLIDAY.slice(0, 4)); year++) {
    for (const holiday of viennaHolidays(year)) {
      if (holiday.date < fromDate || holiday.date > LAST_HOLIDAY) continue;
      reminders.push({ ...holiday, remindOn: addDays(holiday.date, -DAYS_AHEAD), sunday: isSunday(holiday.date) });
    }
  }
  return reminders;
}

/**
 * The reminders to send at `now`. Each is due from 09:00 Vienna time on its day
 * until its holiday begins, so a missed hourly run reminds late rather than
 * never. The alert key keeps each reminder to one alert.
 */
export function dueHolidayReminders(now: Date): HolidayReminder[] {
  const { dateStr: today, time24 } = getZonedParts(now, TIME_ZONE);
  if (isSunday(today)) return [];
  return holidayReminders(addDays(today, 1)).filter((reminder) => !reminder.sunday
    && (reminder.remindOn < today || (reminder.remindOn === today && time24 >= SEND_FROM)));
}

const alertKey = (holiday: ViennaHoliday) => `holiday:${holiday.date}`;

const longDate = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
});

export function holidayAlert(reminder: HolidayReminder, now: Date): AdminAlert {
  const days = Math.round((dayStart(reminder.date) - dayStart(getZonedParts(now, TIME_ZONE).dateStr)) / DAY_MS);
  return {
    key: alertKey(reminder),
    kind: 'holiday',
    title: `${reminder.statutory ? 'Public holiday' : 'Vienna holiday'} in ${days} day${days === 1 ? '' : 's'}`,
    body: `${reminder.name} (${reminder.localName})\n${longDate.format(dayStart(reminder.date))}`
      + (reminder.statutory ? '' : '\nSchools close; not a statutory day off'),
  };
}

/** Pushes every reminder due at `now`. One that reached no device is retried by the next run. */
export async function sendDueHolidayReminders(now: Date): Promise<{ due: number; retry: number }> {
  const due = dueHolidayReminders(now);
  let retry = 0;
  for (const reminder of due) {
    if (!(await notifyAdmin(holidayAlert(reminder, now)))) retry++;
  }
  return { due: due.length, retry };
}

/** The coming holidays for the admin app, marking the reminders already sent. */
export async function holidayReminderSchedule(now = new Date()) {
  const reminders = holidayReminders(addDays(getZonedParts(now, TIME_ZONE).dateStr, 1));
  const sent = new Map((await alertsByKey(reminders.map(alertKey))).map((alert) => [alert.alert_key, alert]));
  return reminders.map((reminder) => {
    const alert = sent.get(alertKey(reminder));
    return { ...reminder, sentAt: alert ? new Date(alert.created_at).toISOString() : null, delivered: alert?.delivered ?? 0 };
  });
}
