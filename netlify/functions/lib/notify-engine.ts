import pool from '../db';
import { notifyAdmin } from './admin-alerts';
import { loadAvailability } from './availability-store';
import { nextHolidayReminderAt, sendDueHolidayReminders } from './holidays';
import { nextMeetingReminderAt, sendDueMeetingReminders } from './meeting-reminders';
import { nextMonitorCheckAt, runDueMonitors, seedDefaultMonitors } from './monitor-runner';
import { escalateDueEvents, nextPendingDelivery, releaseDueEvents, sendDigestIfDue } from './notify-delivery';
import { loadNotificationSettings } from './notify-settings';
import { ensureAdminAlertTables, jobFinished, jobStarted } from './notify-store';
import { nextWindowReminderAt, sendDueWindowReminders } from './watch-reminders';
import { getZonedParts, zonedTimeToDate } from '../../../src/lib/zonedTime';
import { atLeast, SEVERITIES, type NotificationSettings } from '../../../src/lib/notificationModel';

// The notification engine's scheduled run (netlify/functions/notification-engine,
// every 5 minutes): it releases alerts held for quiet hours, retries pushes that
// reached no device, repeats unacknowledged critical alerts, sends the holiday,
// call and watch-window reminders and the daily digest, and runs the website
// monitors that are due, all within the run's time budget.
//
// To keep the database asleep between jobs, each run works out when the next
// piece of work is due and later runs on the same warm instance skip until then,
// checking in at least every NOTIFY_ENGINE_IDLE_MINUTES (default 15) for work
// another function created meanwhile (a new booking, a held alert, a new monitor).

const JOB = 'notification-engine';
const BUDGET_MS = 22_000;
const DEFAULT_IDLE_MINUTES = 15;

let gateUntil = 0;

function idleMinutes(): number {
  const value = Number.parseInt(process.env.NOTIFY_ENGINE_IDLE_MINUTES ?? '', 10);
  return Number.isInteger(value) && value >= 5 && value <= 60 ? value : DEFAULT_IDLE_MINUTES;
}

async function nextEscalationAt(settings: NotificationSettings): Promise<Date | null> {
  if (!settings.escalation.enabled) return null;
  const row = (await pool.query<{ at: Date | null }>(`SELECT MIN(last_push_at) AS at FROM admin_alerts
    WHERE delivery = 'sent' AND severity = ANY($1) AND read_at IS NULL AND acknowledged_at IS NULL AND archived_at IS NULL
      AND dismissed_at IS NULL AND escalations < $2 AND created_at > NOW() - INTERVAL '2 days'`,
  [SEVERITIES.filter((severity) => atLeast(severity, settings.escalation.minSeverity)), settings.escalation.maxRepeats])).rows[0];
  return row?.at ? new Date(new Date(row.at).getTime() + settings.escalation.afterMinutes * 60_000) : null;
}

async function nextDigestAt(settings: NotificationSettings, now: Date): Promise<Date | null> {
  const pending = (await pool.query(`SELECT 1 FROM admin_alerts WHERE delivery = 'digest' LIMIT 1`)).rows.length;
  if (!pending) return null;
  const { dateStr } = getZonedParts(now, settings.timeZone);
  const today = zonedTimeToDate(dateStr, settings.digest.time, settings.timeZone);
  return today > now ? today : new Date(today.getTime() + 86_400_000);
}

async function pruneDaily(now: Date) {
  const last = (await pool.query<{ last_success_at: Date | null }>(`SELECT last_success_at FROM notification_jobs WHERE name = 'prune'`)).rows[0];
  if (last?.last_success_at && now.getTime() - new Date(last.last_success_at).getTime() < 20 * 3_600_000) return null;
  await jobStarted('prune');
  const deliveries = await pool.query(`DELETE FROM admin_alert_deliveries WHERE created_at < NOW() - INTERVAL '90 days'`);
  const alerts = await pool.query(`DELETE FROM admin_alerts WHERE kind IN ('monitor', 'system', 'digest', 'test')
    AND created_at < NOW() - INTERVAL '180 days' AND (read_at IS NOT NULL OR archived_at IS NOT NULL OR dismissed_at IS NOT NULL)`);
  const windows = await pool.query(`DELETE FROM site_monitor_windows WHERE ends_at < NOW() - INTERVAL '30 days'`).catch(() => ({ rowCount: 0 }));
  const summary = { deliveries: deliveries.rowCount ?? 0, alerts: alerts.rowCount ?? 0, windows: windows.rowCount ?? 0 };
  await jobFinished('prune', summary);
  return summary;
}

export interface EngineResult {
  skipped: boolean;
  summary?: Record<string, unknown>;
  nextRunAt: string | null;
  error?: string;
}

/** One engine run. `force` ignores the in-memory gate (manual runs, tests). */
export async function runEngine(now = new Date(), options: { force?: boolean; budgetMs?: number } = {}): Promise<EngineResult> {
  if (!options.force && Date.now() < gateUntil) return { skipped: true, nextRunAt: new Date(gateUntil).toISOString() };
  const deadline = Date.now() + (options.budgetMs ?? BUDGET_MS);
  const summary: Record<string, unknown> = {};
  await ensureAdminAlertTables();
  await jobStarted(JOB);
  try {
    const settings = await loadNotificationSettings();
    summary.deliveries = await releaseDueEvents(settings, now, deadline);
    summary.escalations = await escalateDueEvents(settings, now, deadline);
    summary.holidays = await sendDueHolidayReminders(settings, now);
    const scheduleZone = (await loadAvailability().catch(() => null))?.config.timezone ?? settings.timeZone;
    summary.calls = await sendDueMeetingReminders(settings, scheduleZone, now);
    summary.windows = await sendDueWindowReminders(settings, now);
    summary.digest = await sendDigestIfDue(settings, now, (alert) => notifyAdmin(alert, now));
    summary.seeded = await seedDefaultMonitors(settings);
    summary.monitors = await runDueMonitors(settings, now, deadline);
    summary.pruned = await pruneDaily(now);

    const candidates = await Promise.all([
      nextPendingDelivery(), nextEscalationAt(settings), nextDigestAt(settings, now), nextMonitorCheckAt(),
      nextMeetingReminderAt(settings, now), nextWindowReminderAt(settings, now),
    ]);
    candidates.push(nextHolidayReminderAt(settings, now));
    const cap = now.getTime() + idleMinutes() * 60_000;
    const next = Math.min(cap, ...candidates.filter((d): d is Date => d !== null).map((d) => d.getTime()));
    // Work left over from this run (a full budget) is picked up by the next run.
    gateUntil = (summary.monitors as { remaining: number }).remaining > 0 ? 0 : next;
    await jobFinished(JOB, summary);
    return { skipped: false, summary, nextRunAt: new Date(Math.max(next, now.getTime())).toISOString() };
  } catch (error) {
    gateUntil = 0;
    const message = error instanceof Error ? error.message : String(error);
    console.error('Notification engine run failed', message);
    await jobFinished(JOB, summary, message).catch(() => undefined);
    return { skipped: false, summary, nextRunAt: null, error: message };
  }
}

/** Forgets the gate, so the next run does its checks (tests, and after admin changes in this instance). */
export function wakeEngine(): void {
  gateUntil = 0;
}
