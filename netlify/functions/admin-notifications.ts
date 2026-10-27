import './envLoader';
import type { Context } from '@netlify/functions';
import { isAdminRequest } from './lib/admin-auth';
import { hasDatabaseConfig, notifyAdmin } from './lib/admin-alerts';
import { loadAvailability } from './lib/availability-store';
import { adminCalls, cancelCall, rescheduleCall, type AdminCall } from './lib/booking-store';
import { HOLIDAY_DATA, holidayCountries, holidayStates, previewCalendar } from './lib/holidays';
import { dueOffset } from './lib/meeting-reminders';
import { emailFallbackConfigured } from './lib/notify-email';
import { runEngine, wakeEngine } from './lib/notify-engine';
import {
  ACTIONS, getEvent, health, listEvents, markAllRead, markEvents, metrics, parseFilter, unreadCount,
} from './lib/notify-feed';
import { loadStoredSettings, saveNotificationSettings } from './lib/notify-settings';
import {
  DEFAULT_NOTIFICATION_SETTINGS, parseNotificationSettings, type HolidayCalendarConfig,
} from '../../src/lib/notificationModel';

// The notification center (/admin/notifications) and its settings
// (/admin/notification-settings): the event feed and inbox actions, metrics and
// system health, notification preferences, holiday calendars, and the upcoming
// calls with cancel / move. Every action requires an admin session.

const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store, max-age=0' };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ADMIN_BUDGET_MS = 8000; // synchronous functions time out after 10 seconds

function callView(call: AdminCall, offsets: number[], now: Date) {
  return {
    requestId: call.request_id, bookingId: call.booking_id, startsAt: call.starts_at, endsAt: call.ends_at,
    createdAt: call.created_at, ownerName: call.owner_name, schoolName: call.school_name, email: call.email,
    cancelledAt: call.cancelled_at, rescheduledAt: call.rescheduled_at, rescheduledFrom: call.rescheduled_from,
    reminders: offsets.map((offset) => ({
      minutes: offset,
      at: new Date(new Date(call.starts_at).getTime() - offset * 60_000).toISOString(),
      skipped: new Date(call.starts_at).getTime() - offset * 60_000 < new Date(call.rescheduled_at ?? call.created_at).getTime(),
    })),
    nextReminder: dueOffset(call, offsets, now),
  };
}

async function settingsPayload() {
  const stored = await loadStoredSettings();
  return {
    ...stored, defaults: DEFAULT_NOTIFICATION_SETTINGS, emailConfigured: emailFallbackConfigured(),
    holidayData: HOLIDAY_DATA, canSave: hasDatabaseConfig(),
  };
}

export default async (req: Request, _context: Context) => {
  if (req.method !== 'POST') return json(405, { error: 'Method not allowed' });
  const body = await req.json().catch(() => null);
  if (!process.env.PASSWORD?.trim()) return json(500, { error: 'PASSWORD is not configured' });
  if (!isAdminRequest(req, body)) return json(401, { error: 'Invalid password' });
  if (!hasDatabaseConfig()) return json(503, { error: 'Database is not configured' });

  try {
    switch (body?.action) {
      case 'summary':
        return json(200, { unread: await unreadCount() });

      case 'list': {
        const filter = parseFilter(body.filter);
        const [feed, summary] = await Promise.all([listEvents(filter), filter.offset === 0 ? metrics() : null]);
        return json(200, { ...feed, metrics: summary });
      }

      case 'get': {
        if (typeof body.id !== 'string' || !UUID.test(body.id)) return json(400, { error: 'Invalid event id' });
        const event = await getEvent(body.id);
        return event ? json(200, { event }) : json(404, { error: 'This notification no longer exists.' });
      }

      case 'mark': {
        const ids = Array.isArray(body.ids) ? body.ids.filter((id: unknown) => typeof id === 'string' && UUID.test(id)).slice(0, 200) : [];
        if (!ids.length || !ACTIONS.includes(body.mark)) return json(400, { error: 'Invalid notification action' });
        const updated = await markEvents(ids, body.mark);
        return json(200, { updated, unread: await unreadCount() });
      }

      case 'mark-all-read':
        await markAllRead();
        return json(200, { updated: true, unread: 0 });

      case 'health': {
        const { settings } = await loadStoredSettings();
        const [m, h] = await Promise.all([metrics(), health(settings)]);
        return json(200, { metrics: m, health: h });
      }

      case 'settings':
        return json(200, await settingsPayload());

      case 'save-settings': {
        const parsed = parseNotificationSettings(body.settings);
        if (!parsed.ok) return json(400, { error: parsed.error });
        await saveNotificationSettings(parsed.settings);
        wakeEngine();
        return json(200, await settingsPayload());
      }

      case 'holiday-countries':
        return json(200, { countries: holidayCountries() });

      case 'holiday-states':
        return json(200, { states: holidayStates(String(body.country ?? '').toUpperCase()) });

      case 'holiday-preview': {
        const parsed = parseNotificationSettings({ holidays: [body.calendar] });
        if (!parsed.ok) return json(400, { error: parsed.error });
        return json(200, previewCalendar(parsed.settings.holidays[0] as HolidayCalendarConfig));
      }

      case 'calls': {
        const now = new Date();
        const { settings } = await loadStoredSettings();
        const [calls, availability] = await Promise.all([
          adminCalls(new Date(now.getTime() - 2 * 3_600_000), new Date(now.getTime() + 60 * 86_400_000)),
          loadAvailability().catch(() => null),
        ]);
        return json(200, {
          calls: calls.map((call) => callView(call, settings.meetingReminders.enabled ? settings.meetingReminders.offsets : [], now)),
          scheduleZone: availability?.config.timezone ?? null,
          timeZone: settings.timeZone,
        });
      }

      case 'cancel-call': {
        if (typeof body.requestId !== 'string' || !UUID.test(body.requestId)) return json(400, { error: 'Invalid call' });
        const call = await cancelCall(body.requestId.toLowerCase());
        if (!call) return json(409, { error: 'This call is already cancelled or no longer exists.' });
        await notifyAdmin({
          key: `call-cancelled:${call.request_id}`, kind: 'booking', category: 'booking', severity: 'normal',
          title: 'Call cancelled', body: `${call.owner_name} · ${call.school_name}\nBooking ${call.booking_id}\nCancelled in MatBoss Admin; its reminders are off and the time is open again.`,
          push: { title: 'Call cancelled', body: `Booking ${call.booking_id}` },
          source: { name: 'MatBoss Admin', routing: { severity: null, push: 'never', quietBypass: false, maxPerHour: null, cooldownMinutes: null } },
          details: { bookingId: call.booking_id, startsAt: call.starts_at },
        });
        return json(200, { cancelled: true });
      }

      case 'reschedule-call': {
        if (typeof body.requestId !== 'string' || !UUID.test(body.requestId)) return json(400, { error: 'Invalid call' });
        const start = new Date(typeof body.start === 'string' ? body.start : NaN);
        if (Number.isNaN(start.getTime())) return json(400, { error: 'Pick the new date and time.' });
        if (start.getTime() < Date.now() + 5 * 60_000) return json(400, { error: 'The new time must be in the future.' });
        if (start.getTime() > Date.now() + 400 * 86_400_000) return json(400, { error: 'The new time is too far ahead.' });
        if (start.getUTCSeconds() || start.getUTCMilliseconds()) return json(400, { error: 'Pick a time on a whole minute.' });
        const { call, conflict } = await rescheduleCall(body.requestId.toLowerCase(), start);
        if (conflict) return json(409, { error: 'That time overlaps another booked call.' });
        if (!call) return json(409, { error: 'This call is cancelled or no longer exists.' });
        await notifyAdmin({
          key: `call-moved:${call.request_id}:${new Date(call.starts_at).getTime()}`, kind: 'booking', category: 'booking', severity: 'normal',
          title: 'Call moved', body: `${call.owner_name} · ${call.school_name}\nBooking ${call.booking_id}\nMoved in MatBoss Admin; reminders follow the new time.`,
          push: { title: 'Call moved', body: `Booking ${call.booking_id}` },
          effectiveAt: new Date(call.starts_at),
          source: { name: 'MatBoss Admin', routing: { severity: null, push: 'never', quietBypass: false, maxPerHour: null, cooldownMinutes: null } },
          details: { bookingId: call.booking_id, startsAt: call.starts_at, previousStart: call.rescheduled_from },
        });
        return json(200, { moved: true });
      }

      case 'run-engine':
        return json(200, await runEngine(new Date(), { force: true, budgetMs: ADMIN_BUDGET_MS }));

      default:
        return json(400, { error: 'Unknown action' });
    }
  } catch (err: any) {
    console.error('Admin notifications request failed:', err?.message);
    return json(500, { error: 'Notifications request failed' });
  }
};
