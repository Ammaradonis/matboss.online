import { Link } from 'react-router-dom';
import type { HolidayReminderRecord } from '../../lib/adminApp';

// The coming holidays of the holiday calendars in the alert settings, and their
// phone reminders, sent by the notification engine.

const dayFormat = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' });
const formatDay = (date: string) => dayFormat.format(new Date(`${date}T00:00:00Z`));
const formatTime = (time: string) => time.replace(/^0/, '');

function reminderStatus(holiday: HolidayReminderRecord): { text: string; tone: string } {
  if (holiday.sunday) return { text: 'On a Sunday · no reminder', tone: 'text-gray-500' };
  if (!holiday.sentAt) return { text: `Reminder ${formatDay(holiday.remindOn)}, ${formatTime(holiday.sendAt)}`, tone: 'text-gray-400' };
  return holiday.delivered
    ? { text: `Reminder sent · delivered to ${holiday.delivered}`, tone: 'text-green-300' }
    : { text: 'Reminder sent · reached no device', tone: 'text-red-300' };
}

export default function HolidayReminders({ holidays }: { holidays: HolidayReminderRecord[] }) {
  const next = holidays.find((holiday) => !holiday.sunday && !holiday.sentAt);
  const calendars = [...new Set(holidays.map((holiday) => holiday.calendarLabel))];
  return (
    <div className="mt-6">
      <h3 className="text-[11px] font-mono uppercase tracking-[0.3em] text-gray-400">Holidays</h3>
      <p className="mt-2 text-xs leading-relaxed text-gray-500">
        Reminders before each holiday in {calendars.length ? calendars.join(', ') : 'your holiday calendars'}.
        Change the calendars and timing in <Link to="/admin/notification-settings" className="text-dojo-gold underline underline-offset-2">Alert settings</Link>.
      </p>
      <p className="mt-3 text-sm text-gray-300">
        {next ? (
          <>
            Next reminder: <span className="text-white">{formatDay(next.remindOn)} at {formatTime(next.sendAt)}</span>, for {next.name} on{' '}
            {formatDay(next.date)}.
          </>
        ) : (
          'No reminders left to send in the current calendars.'
        )}
      </p>
      {holidays.length > 0 && (
        <details className="mt-3 rounded-2xl border border-white/10 bg-black/25">
          <summary className="cursor-pointer px-4 py-3 text-xs font-mono uppercase tracking-[0.2em] text-gray-400 hover:text-white">
            All {holidays.length} holidays
          </summary>
          <ul className="divide-y divide-white/5 px-4 pb-1">
            {holidays.map((holiday) => {
              const status = reminderStatus(holiday);
              return (
                <li key={holiday.key} className="flex gap-3 py-3">
                  <span className="w-24 shrink-0 font-mono text-xs leading-relaxed text-dojo-gold">
                    {formatDay(holiday.date)}
                    <span className="block text-gray-500">{holiday.date.slice(0, 4)}</span>
                  </span>
                  <div className="min-w-0 text-sm">
                    <p className="text-white">
                      {holiday.name} <span className="text-gray-500">· {holiday.localName}</span>
                    </p>
                    {calendars.length > 1 && <p className="mt-0.5 text-xs text-gray-500">{holiday.calendarLabel}</p>}
                    {holiday.note && <p className="mt-0.5 text-xs text-gray-500">{holiday.note}</p>}
                    <p className={`mt-0.5 text-xs ${status.tone}`}>{status.text}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </div>
  );
}
