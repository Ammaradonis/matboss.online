import pool from '../db';
import { ensureBookingTables } from './booking-store';
import { ensureMonitorTables } from './monitor-store';
import { emailFallbackConfigured } from './notify-email';
import { ensureAdminAlertTables, listJobs } from './notify-store';
import { CATEGORIES, SEVERITIES, type NotificationSettings } from '../../../src/lib/notificationModel';

// The notification center's reads and inbox actions: the filtered event feed,
// one event with its evidence, history and delivery attempts, the summary
// metrics, and the health of every moving part (scheduled jobs, monitors, push
// devices, email fallback).

export const STATUSES = ['inbox', 'unread', 'acknowledged', 'archived', 'all'] as const;
export type FeedStatus = typeof STATUSES[number];
export const ACTIONS = ['read', 'unread', 'acknowledge', 'archive', 'dismiss', 'restore'] as const;
export type FeedAction = typeof ACTIONS[number];

export interface FeedFilter {
  status: FeedStatus;
  categories: string[];
  severities: string[];
  search: string;
  sort: 'newest' | 'oldest' | 'severity';
  offset: number;
  limit: number;
}

const SUMMARY_FIELDS = `id, alert_key, kind, category, severity, title, body, url, source_name, source_url, verification,
  confidence, created_at, updated_at, effective_at, version, delivery, delivery_reason, deliver_after, delivered, failed,
  push_count, last_push_at, escalations, read_at, acknowledged_at, archived_at, dismissed_at, emailed_at`;

const SEVERITY_ORDER = `CASE severity WHEN 'critical' THEN 3 WHEN 'high' THEN 2 WHEN 'normal' THEN 1 ELSE 0 END`;

export function parseFilter(raw: any): FeedFilter {
  const list = (value: unknown, allowed: readonly string[]) => (Array.isArray(value) ? value : [])
    .filter((v): v is string => typeof v === 'string' && allowed.includes(v));
  const offset = Number(raw?.offset);
  return {
    status: STATUSES.includes(raw?.status) ? raw.status : 'inbox',
    categories: list(raw?.categories, CATEGORIES),
    severities: list(raw?.severities, SEVERITIES),
    search: typeof raw?.search === 'string' ? raw.search.trim().slice(0, 100) : '',
    sort: ['newest', 'oldest', 'severity'].includes(raw?.sort) ? raw.sort : 'newest',
    offset: Number.isInteger(offset) && offset >= 0 && offset < 100_000 ? offset : 0,
    limit: 30,
  };
}

const STATUS_SQL: Record<FeedStatus, string> = {
  inbox: 'archived_at IS NULL AND dismissed_at IS NULL',
  unread: 'read_at IS NULL AND archived_at IS NULL AND dismissed_at IS NULL',
  acknowledged: 'acknowledged_at IS NOT NULL AND archived_at IS NULL AND dismissed_at IS NULL',
  archived: '(archived_at IS NOT NULL OR dismissed_at IS NOT NULL)',
  all: 'TRUE',
};

export async function listEvents(filter: FeedFilter) {
  await ensureAdminAlertTables();
  const params: unknown[] = [];
  const where = [STATUS_SQL[filter.status]];
  if (filter.categories.length) {
    params.push(filter.categories);
    where.push(`category = ANY($${params.length})`);
  }
  if (filter.severities.length) {
    params.push(filter.severities);
    where.push(`severity = ANY($${params.length})`);
  }
  if (filter.search) {
    params.push(`%${filter.search.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
    where.push(`(title ILIKE $${params.length} OR body ILIKE $${params.length} OR source_name ILIKE $${params.length})`);
  }
  const order = filter.sort === 'oldest' ? 'updated_at ASC' : filter.sort === 'severity' ? `${SEVERITY_ORDER} DESC, updated_at DESC` : 'updated_at DESC';
  const sql = `FROM admin_alerts WHERE ${where.join(' AND ')}`;
  const [rows, count] = await Promise.all([
    pool.query(`SELECT ${SUMMARY_FIELDS} ${sql} ORDER BY ${order} LIMIT ${filter.limit} OFFSET ${filter.offset}`, params),
    pool.query<{ n: number }>(`SELECT COUNT(*)::int AS n ${sql}`, params),
  ]);
  return { events: rows.rows, total: count.rows[0].n, offset: filter.offset, limit: filter.limit };
}

export async function getEvent(id: string) {
  await ensureAdminAlertTables();
  const event = (await pool.query(`SELECT ${SUMMARY_FIELDS}, details, history, routing, thread_key, occurred_at, expires_at, retry_count
    FROM admin_alerts WHERE id = $1`, [id])).rows[0];
  if (!event) return null;
  const deliveries = (await pool.query(`SELECT channel, target, status, outcome, detail, created_at FROM admin_alert_deliveries
    WHERE alert_id = $1 ORDER BY created_at DESC LIMIT 40`, [id])).rows;
  return { ...event, deliveries };
}

const ACTION_SQL: Record<FeedAction, string> = {
  read: 'read_at = COALESCE(read_at, NOW())',
  unread: 'read_at = NULL',
  acknowledge: 'acknowledged_at = COALESCE(acknowledged_at, NOW()), read_at = COALESCE(read_at, NOW())',
  archive: 'archived_at = COALESCE(archived_at, NOW()), read_at = COALESCE(read_at, NOW())',
  dismiss: 'dismissed_at = COALESCE(dismissed_at, NOW()), read_at = COALESCE(read_at, NOW())',
  restore: 'archived_at = NULL, dismissed_at = NULL',
};

export async function markEvents(ids: string[], action: FeedAction): Promise<number> {
  await ensureAdminAlertTables();
  // Archived, dismissed or acknowledged events also leave the digest queue.
  const leaveDigest = ['acknowledge', 'archive', 'dismiss'].includes(action)
    ? `, delivery = CASE WHEN delivery = 'digest' THEN 'feed' ELSE delivery END` : '';
  const result = await pool.query(`UPDATE admin_alerts SET ${ACTION_SQL[action]}${leaveDigest} WHERE id = ANY($1::uuid[])`, [ids]);
  return result.rowCount ?? 0;
}

export async function markAllRead(): Promise<number> {
  await ensureAdminAlertTables();
  return (await pool.query('UPDATE admin_alerts SET read_at = NOW() WHERE read_at IS NULL')).rowCount ?? 0;
}

export async function unreadCount(): Promise<number> {
  await ensureAdminAlertTables();
  return (await pool.query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM admin_alerts
    WHERE read_at IS NULL AND archived_at IS NULL AND dismissed_at IS NULL AND kind <> 'digest'`)).rows[0].n;
}

export async function metrics() {
  await Promise.all([ensureAdminAlertTables(), ensureMonitorTables(), ensureBookingTables()]);
  const [alerts, monitors, calls] = await Promise.all([
    pool.query(`SELECT
        COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '24 hours' AND kind NOT IN ('digest', 'test'))::int AS new_24h,
        COUNT(*) FILTER (WHERE read_at IS NULL AND archived_at IS NULL AND dismissed_at IS NULL AND kind <> 'digest')::int AS unread,
        COUNT(*) FILTER (WHERE category = 'preorder' AND kind = 'monitor' AND archived_at IS NULL AND dismissed_at IS NULL
          AND created_at > NOW() - INTERVAL '30 days')::int AS preorder,
        COUNT(*) FILTER (WHERE details->>'outcome' = 'paid' AND created_at > NOW() - INTERVAL '7 days')::int AS payments,
        COUNT(*) FILTER (WHERE details->>'outcome' = 'issue' AND created_at > NOW() - INTERVAL '7 days')::int AS payment_issues,
        COUNT(*) FILTER (WHERE delivery IN ('retry', 'failed') AND created_at > NOW() - INTERVAL '7 days')::int AS delivery_failures
      FROM admin_alerts`),
    pool.query(`SELECT COUNT(*) FILTER (WHERE enabled)::int AS active, COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE enabled AND consecutive_failures >= 3)::int AS failing FROM site_monitors`),
    pool.query(`SELECT COUNT(*)::int AS upcoming, MIN(starts_at) AS next FROM call_reservations
      WHERE cancelled_at IS NULL AND starts_at > NOW() AND starts_at <= NOW() + INTERVAL '7 days'`),
  ]);
  const a = alerts.rows[0];
  return {
    newLast24h: a.new_24h, unread: a.unread, preorderOpportunities: a.preorder, paymentsLast7d: a.payments,
    paymentIssuesLast7d: a.payment_issues, deliveryFailuresLast7d: a.delivery_failures,
    activeMonitors: monitors.rows[0].active, totalMonitors: monitors.rows[0].total, failingMonitors: monitors.rows[0].failing,
    upcomingCalls: calls.rows[0].upcoming, nextCallAt: calls.rows[0].next,
  };
}

export async function health(settings: NotificationSettings, now = new Date()) {
  await Promise.all([ensureAdminAlertTables(), ensureMonitorTables()]);
  const [jobs, devices, monitors, pending] = await Promise.all([
    listJobs(),
    pool.query(`SELECT label, created_at, last_success_at, last_failure_at, last_status FROM admin_push_devices ORDER BY created_at`),
    pool.query(`SELECT id, name, url, enabled, last_checked_at, last_success_at, next_check_at, last_outcome, last_error,
        consecutive_failures FROM site_monitors ORDER BY name`),
    pool.query(`SELECT COUNT(*) FILTER (WHERE delivery = 'held')::int AS held, COUNT(*) FILTER (WHERE delivery = 'retry')::int AS retrying,
        COUNT(*) FILTER (WHERE delivery = 'digest')::int AS digest, COUNT(*) FILTER (WHERE delivery = 'failed'
          AND created_at > NOW() - INTERVAL '7 days')::int AS failed FROM admin_alerts`),
  ]);
  const engine = jobs.find((job) => job.name === 'notification-engine') ?? null;
  const enabled = monitors.rows.filter((m) => m.enabled);
  const nextCheck = enabled.map((m) => new Date(m.next_check_at).getTime()).sort((x, y) => x - y)[0];
  const warnings: string[] = [];
  if (!engine?.last_finished_at) warnings.push('The notification engine has not run yet. It runs every 5 minutes on the live site once deployed.');
  else if (now.getTime() - new Date(engine.last_finished_at).getTime() > 30 * 60_000) {
    warnings.push(`The notification engine last ran ${Math.round((now.getTime() - new Date(engine.last_finished_at).getTime()) / 60_000)} minutes ago.`);
  }
  if (engine?.last_error && engine.last_error_at && (!engine.last_success_at || new Date(engine.last_error_at) > new Date(engine.last_success_at))) {
    warnings.push(`The last engine run failed: ${engine.last_error}`);
  }
  if (!devices.rows.length) warnings.push('No device has alerts turned on. Open MatBoss Admin on your phone and tap Turn on alerts.');
  const failing = enabled.filter((m) => m.consecutive_failures >= 3);
  if (failing.length) warnings.push(`${failing.length} monitor${failing.length === 1 ? ' is' : 's are'} failing: ${failing.map((m) => m.name).join(', ')}.`);
  if (settings.email.enabled && !emailFallbackConfigured()) warnings.push('Email fallback is on, but ADMIN_ALERT_EMAIL or a mail provider is not configured.');
  return {
    warnings,
    jobs,
    nextMonitorCheckAt: nextCheck ? new Date(nextCheck).toISOString() : null,
    devices: devices.rows,
    monitors: monitors.rows,
    deliveries: pending.rows[0],
    email: { enabled: settings.email.enabled, configured: emailFallbackConfigured() },
  };
}
