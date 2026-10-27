import { notifyAdmin, type AdminAlert } from './admin-alerts';
import { dueOffset } from './meeting-reminders';
import { upcomingConfirmedWindows, type WindowRow } from './monitor-store';
import type { NotificationSettings } from '../../../src/lib/notificationModel';

// Reminders before a confirmed watch window: an announced preorder opening,
// launch or event time the admin confirmed (or entered), at the offsets in the
// notification settings (by default a day and 15 minutes before). A window that
// came from an official announcement says so; one the admin entered is labelled
// as theirs, never as an official date.

function when(window: WindowRow, settings: NotificationSettings): string {
  const start = new Date(window.starts_at);
  return window.time_known
    ? new Intl.DateTimeFormat('en-US', { timeZone: settings.timeZone, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(start)
    : new Intl.DateTimeFormat('en-US', { timeZone: settings.timeZone, weekday: 'short', month: 'short', day: 'numeric' }).format(start);
}

function until(start: Date, now: Date): string {
  const minutes = Math.max(1, Math.round((start.getTime() - now.getTime()) / 60_000));
  if (minutes < 90) return `${minutes} min`;
  if (minutes < 36 * 60) return `${Math.round(minutes / 60)} h`;
  return `${Math.round(minutes / 1440)} days`;
}

export function windowReminderAlert(window: WindowRow, offset: number, settings: NotificationSettings, now: Date): AdminAlert {
  const start = new Date(window.starts_at);
  const brand = window.brand === 'apple' ? 'Apple' : window.brand === 'samsung' ? 'Samsung' : window.brand;
  const origin = window.verification === 'manual'
    ? 'Your own watch window, not an official date.'
    : 'From an official announcement you confirmed. Open the source to check the details.';
  return {
    key: `window:${window.id}:${offset}:${start.getTime()}`,
    kind: 'system',
    category: 'preorder',
    severity: 'high',
    title: `${brand.toUpperCase()} — WATCH WINDOW IN ${until(start, now).toUpperCase()}`,
    body: `${window.title}\n${when(window, settings)}\n${origin} Matching monitors are checked every 5 minutes from 30 minutes before.`,
    url: '/admin/monitors?view=windows',
    verification: 'scheduled',
    source: { name: window.title, url: window.source_url ?? undefined },
    effectiveAt: start,
    expiresAt: new Date(window.ends_at),
    details: { window: { id: window.id, verification: window.verification, timeKnown: window.time_known } },
  };
}

export async function sendDueWindowReminders(settings: NotificationSettings, now: Date) {
  const { enabled, offsets } = settings.watchReminders;
  if (!enabled || !offsets.length) return { due: 0, retry: 0 };
  const windows = await upcomingConfirmedWindows(now, Math.max(...offsets));
  let due = 0;
  let retry = 0;
  for (const window of windows) {
    const offset = dueOffset({ starts_at: window.starts_at, created_at: window.updated_at, rescheduled_at: null }, offsets, now);
    if (offset === null) continue;
    due++;
    if (!(await notifyAdmin(windowReminderAlert(window, offset, settings, now), now))) retry++;
  }
  return { due, retry };
}

export async function nextWindowReminderAt(settings: NotificationSettings, now: Date): Promise<Date | null> {
  const { enabled, offsets } = settings.watchReminders;
  if (!enabled || !offsets.length) return null;
  let next: number | null = null;
  for (const window of await upcomingConfirmedWindows(now, Math.max(...offsets) + 2 * 1440)) {
    for (const offset of offsets) {
      const at = new Date(window.starts_at).getTime() - offset * 60_000;
      if (at > now.getTime() && (next === null || at < next)) next = at;
    }
  }
  return next === null ? null : new Date(next);
}
