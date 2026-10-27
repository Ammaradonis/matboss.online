import pool from '../db';
import { notifyAdmin, type AdminAlert } from './admin-alerts';
import { ensureBookingTables } from './booking-store';
import { describeOffset, type NotificationSettings } from '../../../src/lib/notificationModel';

// Reminders before each booked call, at the offsets in the notification
// settings (by default a day, an hour and 15 minutes before). Times are absolute
// instants, so daylight-saving changes never shift a reminder; they are shown in
// the admin's time zone and in the booking schedule's zone.
//
// A reminder is keyed by the call and its start time: moving a call makes fresh
// reminders, and a cancelled call gets none. A reminder whose time had already
// passed when the call was booked or moved is skipped (the booking alert covers
// it), and one the engine reaches far too late is dropped rather than sent stale.

const MAX_LATE_MINUTES = 60;

interface UpcomingCall {
  request_id: string;
  booking_id: string;
  starts_at: Date;
  created_at: Date;
  rescheduled_at: Date | null;
  owner_name: string;
  school_name: string;
}

const graceMs = (offset: number) => Math.min(offset / 2, MAX_LATE_MINUTES) * 60_000;

/** The reminder offset (minutes) due for a call at `now`, or null. Only the closest due one is sent. */
export function dueOffset(call: { starts_at: Date; created_at: Date; rescheduled_at: Date | null }, offsets: number[], now: Date): number | null {
  const start = new Date(call.starts_at).getTime();
  if (start <= now.getTime()) return null;
  const since = new Date(call.rescheduled_at ?? call.created_at).getTime();
  const due = offsets
    .filter((offset) => {
      const at = start - offset * 60_000;
      return at <= now.getTime() && at >= since && now.getTime() - at <= graceMs(offset);
    })
    .sort((a, b) => a - b);
  return due[0] ?? null;
}

function until(start: Date, now: Date): string {
  const minutes = Math.max(1, Math.round((start.getTime() - now.getTime()) / 60_000));
  if (minutes < 45) return `${minutes} minute${minutes === 1 ? '' : 's'}`;
  if (minutes < 20 * 60) {
    const hours = Math.round(minutes / 60);
    return `${hours} hour${hours === 1 ? '' : 's'}`;
  }
  const days = Math.round(minutes / 1440);
  return `${days} day${days === 1 ? '' : 's'}`;
}

export function meetingReminderAlert(call: UpcomingCall, offset: number, settings: NotificationSettings, scheduleZone: string, now: Date): AdminAlert {
  const start = new Date(call.starts_at);
  const format = (timeZone: string) => new Intl.DateTimeFormat('en-US', {
    timeZone, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
  }).format(start);
  const local = format(settings.timeZone);
  const schedule = scheduleZone !== settings.timeZone ? format(scheduleZone) : null;
  const when = schedule && schedule !== local ? `${local} (${schedule})` : local;
  const who = [call.owner_name, call.school_name].map((v) => v?.trim()).filter(Boolean).join(' · ') || 'A booked call';
  const title = `Call in ${until(start, now)}`;
  return {
    key: `meeting:${call.request_id}:${offset}:${start.getTime()}`,
    kind: 'meeting',
    category: 'booking',
    severity: offset <= 60 ? 'high' : 'normal',
    title,
    body: `${who}\n${when}\nBooking ${call.booking_id}`,
    push: { title, body: `${when}\nBooking ${call.booking_id}` },
    url: '/admin/notifications?view=calls',
    verification: 'scheduled',
    effectiveAt: start,
    expiresAt: start,
    details: { bookingId: call.booking_id, reminder: describeOffset(offset), start: start.toISOString(), scheduleZone },
  };
}

/** Sends the call reminders due at `now`. */
export async function sendDueMeetingReminders(settings: NotificationSettings, scheduleZone: string, now: Date) {
  const { enabled, offsets } = settings.meetingReminders;
  if (!enabled || !offsets.length) return { due: 0, retry: 0 };
  await ensureBookingTables();
  const horizon = new Date(now.getTime() + Math.max(...offsets) * 60_000);
  const calls = (await pool.query<UpcomingCall>(`SELECT request_id, booking_id, starts_at, created_at, rescheduled_at,
      owner_name, school_name FROM call_reservations
    WHERE cancelled_at IS NULL AND starts_at > $1 AND starts_at <= $2 ORDER BY starts_at`, [now, horizon])).rows;
  let due = 0;
  let retry = 0;
  for (const call of calls) {
    const offset = dueOffset(call, offsets, now);
    if (offset === null) continue;
    due++;
    if (!(await notifyAdmin(meetingReminderAlert(call, offset, settings, scheduleZone, now), now))) retry++;
  }
  return { due, retry };
}

/** The next moment a call reminder becomes due, so the engine can sleep until then. */
export async function nextMeetingReminderAt(settings: NotificationSettings, now: Date): Promise<Date | null> {
  const { enabled, offsets } = settings.meetingReminders;
  if (!enabled || !offsets.length) return null;
  await ensureBookingTables();
  const horizon = new Date(now.getTime() + (Math.max(...offsets) + 2 * 1440) * 60_000);
  const calls = (await pool.query<{ starts_at: Date }>(`SELECT starts_at FROM call_reservations
    WHERE cancelled_at IS NULL AND starts_at > $1 AND starts_at <= $2`, [now, horizon])).rows;
  let next: number | null = null;
  for (const { starts_at } of calls) {
    for (const offset of offsets) {
      const at = new Date(starts_at).getTime() - offset * 60_000;
      if (at > now.getTime() && (next === null || at < next)) next = at;
    }
  }
  return next === null ? null : new Date(next);
}
