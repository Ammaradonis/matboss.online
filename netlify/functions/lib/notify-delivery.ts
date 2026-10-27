import { createHash } from 'crypto';
import pool from '../db';
import { alertActionToken } from './admin-auth';
import { emailFallbackConfigured, sendAlertEmail } from './notify-email';
import {
  digestDue, escalationDueAt, MAX_PUSH_RETRIES, quietHoursEnd, retryDelayMs, routeEvent, type Route, type SourceRouting,
} from './notify-rules';
import { getVapidKeys, logDelivery, type AlertRow } from './notify-store';
import { sendWebPush, type PushSubscriptionKeys } from './web-push';
import {
  atLeast, CATEGORY_LABELS, SEVERITIES, type Category, type NotificationSettings, type Severity,
} from '../../../src/lib/notificationModel';
import type { AdminAlert } from './admin-alerts';

// Delivery for the alert log: pushing one event to every device, applying the
// routing decision, and the scheduled passes the notification engine runs
// (quiet-hour releases, retries, escalations and the daily digest).
//
// delivery: sent | no_devices | retry | failed | held | digest | digested | feed | expired | pending

const VAPID_SUBJECT = 'https://matboss.online/admin';
const MAX_TITLE = 120;
const MAX_BODY = 400;
const QUIET_REASON = 'Quiet hours: sent when they end.';

export interface DeliveryResult {
  devices: number;
  delivered: number;
  failed: number;
}

export type PushMode = 'new' | 'update' | 'escalation' | 'retry';

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
const topicFor = (row: AlertRow) => createHash('sha256').update(row.thread_key || row.alert_key).digest('base64url').slice(0, 32);

function outcomeFor(status: number): 'accepted' | 'expired' | 'rate_limited' | 'failed' | 'error' {
  if (status >= 200 && status < 300) return 'accepted';
  if (status === 404 || status === 410) return 'expired';
  if (status === 429) return 'rate_limited';
  return status === 0 ? 'error' : 'failed';
}

/** The lock-screen wording: the private variant while lock-screen detail is private. */
function pushText(row: AlertRow, settings: NotificationSettings) {
  const usePrivate = settings.lockScreen === 'private' && row.push_title;
  return { title: usePrivate ? row.push_title! : row.title, body: usePrivate ? row.push_body ?? '' : row.body };
}

/** Sends the event to every device and records each attempt. */
export async function pushEvent(row: AlertRow, settings: NotificationSettings, mode: PushMode = 'new'): Promise<DeliveryResult & { retry: boolean }> {
  const keys = await getVapidKeys();
  const devices = (await pool.query<PushSubscriptionKeys & { label: string }>(
    'SELECT endpoint, p256dh, auth, label FROM admin_push_devices')).rows;
  const text = pushText(row, settings);
  const prefix = mode === 'escalation' ? 'Reminder: ' : mode === 'update' ? 'Updated: ' : '';
  const sentAt = new Date();
  const ttlSeconds = row.expires_at
    ? Math.max(60, Math.min(86_400, Math.round((new Date(row.expires_at).getTime() - sentAt.getTime()) / 1000)))
    : row.severity === 'low' ? 6 * 3600 : 86_400;
  const payload = JSON.stringify({
    id: row.id,
    title: clip(prefix + text.title, MAX_TITLE),
    body: clip(text.body, MAX_BODY),
    kind: row.kind,
    category: row.category,
    severity: row.severity,
    tag: row.thread_key || row.alert_key,
    url: row.url ?? `/admin/notifications?event=${row.id}`,
    source: row.source_url,
    renotify: mode !== 'new',
    requireInteraction: row.severity === 'critical',
    token: alertActionToken(row.id),
    sentAt: sentAt.toISOString(),
  });

  const outcomes = await Promise.all(devices.map(async (device): Promise<'ok' | 'gone' | 'error'> => {
    let status = 0;
    let detail: string | null = null;
    try {
      status = await sendWebPush(device, payload, keys, VAPID_SUBJECT, {
        ttlSeconds, urgency: row.severity === 'low' ? 'normal' : 'high', topic: topicFor(row),
      });
    } catch (error) {
      detail = error instanceof Error ? error.message : String(error);
      console.error('Admin push request failed', detail);
    }
    const outcome = outcomeFor(status);
    await logDelivery({ alertId: row.id, channel: 'push', target: device.label || new URL(device.endpoint).host, status: status || null, outcome, detail });
    if (outcome === 'expired') {
      // The browser dropped this subscription (app uninstalled, site data cleared).
      await pool.query('DELETE FROM admin_push_devices WHERE endpoint = $1', [device.endpoint]);
      return 'gone';
    }
    const ok = outcome === 'accepted';
    await pool.query(`UPDATE admin_push_devices SET last_status = $2,
        last_success_at = CASE WHEN $3::boolean THEN NOW() ELSE last_success_at END,
        last_failure_at = CASE WHEN $3::boolean THEN last_failure_at ELSE NOW() END
      WHERE endpoint = $1`, [device.endpoint, status, ok]);
    if (!ok) console.error('Admin push rejected', status, new URL(device.endpoint).host);
    return ok ? 'ok' : 'error';
  }));

  const delivered = outcomes.filter(o => o === 'ok').length;
  const remaining = outcomes.filter(o => o !== 'gone').length;
  if (mode === 'escalation') {
    // Escalations keep the event's delivery state; they only count as another push.
    await pool.query(`UPDATE admin_alerts SET push_count = push_count + CASE WHEN $2::int > 0 THEN 1 ELSE 0 END,
      last_push_at = CASE WHEN $2::int > 0 THEN NOW() ELSE last_push_at END WHERE id = $1`, [row.id, delivered]);
    return { devices: devices.length, delivered, failed: outcomes.length - delivered, retry: false };
  }
  const retryCount = mode === 'retry' ? row.retry_count + 1 : row.retry_count;
  const delivery = delivered > 0 ? 'sent' : remaining === 0 ? 'no_devices'
    : retryCount < MAX_PUSH_RETRIES ? 'retry' : 'failed';
  const retry = delivery === 'retry';
  const result = { devices: devices.length, delivered, failed: outcomes.length - delivered, retry };
  await pool.query(`UPDATE admin_alerts SET delivered = $2, failed = $3, needs_retry = $4, delivery = $5,
      deliver_after = $6, retry_count = $7, delivery_reason = $8,
      push_count = push_count + CASE WHEN $2::int > 0 THEN 1 ELSE 0 END,
      last_push_at = CASE WHEN $2::int > 0 THEN NOW() ELSE last_push_at END
    WHERE id = $1`,
  [row.id, result.delivered, result.failed, retry, delivery,
    delivery === 'retry' ? new Date(Date.now() + retryDelayMs(retryCount)) : null, retryCount,
    delivery === 'no_devices' ? 'No device has alerts turned on.'
      : delivery === 'failed' ? 'The push service refused it on every device.' : null]);

  // Email only once it is clear the phone missed it: no device, or a second failed attempt.
  if (delivered === 0 && (remaining === 0 || retryCount >= 1 || delivery === 'failed')) {
    await emailFallback(row, settings, text);
  }
  return result;
}

async function emailFallback(row: AlertRow, settings: NotificationSettings, text: { title: string; body: string }) {
  if (!settings.email.enabled || row.emailed_at || !atLeast(row.severity as Severity, settings.email.minSeverity)) return;
  if (!emailFallbackConfigured()) return;
  // Claim first, so concurrent retries email once.
  const claimed = await pool.query('UPDATE admin_alerts SET emailed_at = NOW() WHERE id = $1 AND emailed_at IS NULL RETURNING id', [row.id]);
  if (!claimed.rows.length) return;
  try {
    const provider = await sendAlertEmail({
      subject: `[MatBoss Admin] ${text.title}`,
      text: `${text.body}\n\nThis alert reached no phone, so it was emailed instead.\nOpen it: https://matboss.online/admin/notifications?event=${row.id}`
        + (row.source_url ? `\nSource: ${row.source_url}` : ''),
    });
    await logDelivery({ alertId: row.id, channel: 'email', target: provider, status: null, outcome: 'accepted' });
  } catch (error) {
    await pool.query('UPDATE admin_alerts SET emailed_at = NULL WHERE id = $1', [row.id]);
    await logDelivery({ alertId: row.id, channel: 'email', target: 'email', status: null, outcome: 'failed',
      detail: error instanceof Error ? error.message : String(error) });
  }
}

/** Pushes from this source in the last hour, for its rate limit. */
async function sourcePushesLastHour(sourceId: string | null): Promise<number> {
  if (!sourceId) return 0;
  return (await pool.query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM admin_alerts
    WHERE source_id = $1 AND last_push_at > NOW() - INTERVAL '1 hour'`, [sourceId])).rows[0].n;
}

export async function decideRoute(row: AlertRow, settings: NotificationSettings, now: Date, extra: {
  force?: boolean; isUpdate?: boolean; transition?: boolean; lastThreadPushAt?: Date | null;
} = {}): Promise<Route> {
  return routeEvent({
    category: row.category as Category,
    severity: row.severity as Severity,
    routing: row.routing as SourceRouting | null,
    sourcePushesLastHour: extra.force ? 0 : await sourcePushesLastHour(row.source_id),
    ...extra,
  }, settings, now);
}

/**
 * Carries out a routing decision. Returns false when the event should be
 * reported again (no device received it), as notifyAdmin's callers expect.
 */
const ROUTE_STATE = { hold: 'held', digest: 'digest', feed: 'feed' } as const;

export async function applyRoute(row: AlertRow, route: Route, settings: NotificationSettings, mode: 'new' | 'update' = 'new'): Promise<boolean> {
  if (route.action === 'push') return !(await pushEvent(row, settings, mode)).retry;
  await pool.query(`UPDATE admin_alerts SET delivery = $2, delivery_reason = $3, deliver_after = $4, needs_retry = FALSE
    WHERE id = $1`, [row.id, ROUTE_STATE[route.action], route.reason, route.action === 'hold' ? route.until : null]);
  return true;
}

// ─── Scheduled passes ─────────────────────────────────────────────────────────

/** Events held for quiet hours whose time has come, and pushes due for a retry. */
export async function releaseDueEvents(settings: NotificationSettings, now: Date, deadline: number) {
  const summary = { released: 0, retried: 0, expired: 0 };
  // Claiming sets attempted_at, so an overlapping run or a caller's re-report waits its turn.
  // delivery_reason briefly keeps the state the event was claimed from.
  const due = (await pool.query<AlertRow>(`UPDATE admin_alerts SET attempted_at = NOW(), delivery = 'pending',
      delivery_reason = delivery
    WHERE id IN (SELECT id FROM admin_alerts WHERE delivery IN ('held', 'retry') AND deliver_after <= $1
      ORDER BY deliver_after LIMIT 25 FOR UPDATE SKIP LOCKED)
    RETURNING *`, [now])).rows;
  for (const row of due) {
    const previous = row.delivery_reason === 'held' ? 'held' : 'retry';
    const putBack = (deliverAfter: Date | null) => pool.query(`UPDATE admin_alerts SET delivery = $2, delivery_reason = $3,
      deliver_after = COALESCE($4, deliver_after) WHERE id = $1`,
    [row.id, previous, previous === 'held' ? QUIET_REASON : null, deliverAfter]);
    if (row.expires_at && new Date(row.expires_at) <= now) {
      await pool.query(`UPDATE admin_alerts SET delivery = 'expired', delivery_reason = 'Too late to be useful.', needs_retry = FALSE
        WHERE id = $1`, [row.id]);
      summary.expired++;
      continue;
    }
    if (Date.now() > deadline) { await putBack(null); continue; }
    if (previous === 'held') {
      // Quiet hours may have been changed or extended since the event was held.
      const quietEnd = quietHoursEnd(now, settings);
      const exempt = row.severity === 'critical' && settings.quietHours.allowCritical;
      if (quietEnd && !exempt && !(row.routing as SourceRouting | null)?.quietBypass) { await putBack(quietEnd); continue; }
      await pushEvent(row, settings, row.version > 1 ? 'update' : 'new');
      summary.released++;
    } else {
      await pushEvent(row, settings, 'retry');
      summary.retried++;
    }
  }
  return summary;
}

/** Re-pushes important events nobody has opened or acknowledged. */
export async function escalateDueEvents(settings: NotificationSettings, now: Date, deadline: number) {
  if (!settings.escalation.enabled) return { escalated: 0 };
  const candidates = (await pool.query<AlertRow>(`SELECT * FROM admin_alerts
    WHERE delivery = 'sent' AND read_at IS NULL AND acknowledged_at IS NULL AND archived_at IS NULL AND dismissed_at IS NULL
      AND escalations < $1 AND last_push_at <= $2 AND created_at > $3 AND severity = ANY($4)
    ORDER BY last_push_at LIMIT 10`,
  [settings.escalation.maxRepeats, new Date(now.getTime() - settings.escalation.afterMinutes * 60_000),
    new Date(now.getTime() - 2 * 86_400_000), SEVERITIES.filter((s) => atLeast(s, settings.escalation.minSeverity))])).rows;
  let escalated = 0;
  for (const row of candidates) {
    if (Date.now() > deadline) break;
    const dueAt = escalationDueAt({ ...row, severity: row.severity as Severity }, settings);
    if (!dueAt || dueAt > now) continue;
    if (row.expires_at && new Date(row.expires_at) <= now) continue;
    if (quietHoursEnd(now, settings) && !(row.severity === 'critical' && settings.quietHours.allowCritical)) continue;
    // Claim this escalation step so overlapping runs repeat it once.
    const claimed = (await pool.query<AlertRow>(`UPDATE admin_alerts SET escalations = escalations + 1, last_push_at = NOW()
      WHERE id = $1 AND escalations = $2 RETURNING *`, [row.id, row.escalations])).rows[0];
    if (!claimed) continue;
    await pushEvent(claimed, settings, 'escalation');
    escalated++;
  }
  return { escalated };
}

/**
 * Once a day, one push summarising the events routed to the digest since the
 * last one. The digest is itself an event keyed by the day, so it goes out once.
 */
export async function sendDigestIfDue(settings: NotificationSettings, now: Date, notify: (alert: AdminAlert) => Promise<boolean>) {
  const last = (await pool.query<{ details: any }>(`SELECT details FROM admin_alerts
    WHERE kind = 'digest' ORDER BY created_at DESC LIMIT 1`)).rows[0];
  const { due, date } = digestDue(now, settings, last?.details?.date ?? null);
  // A digest time inside quiet hours waits for them to end.
  if (!due || quietHoursEnd(now, settings)) return { digest: 0 };
  const pending = (await pool.query<AlertRow>(`SELECT * FROM admin_alerts WHERE delivery = 'digest'
    AND archived_at IS NULL AND dismissed_at IS NULL ORDER BY created_at LIMIT 200`)).rows;
  if (!pending.length) return { digest: 0 };
  const counts = new Map<string, number>();
  for (const row of pending) counts.set(row.category, (counts.get(row.category) ?? 0) + 1);
  const breakdown = [...counts].map(([category, n]) => `${n} ${CATEGORY_LABELS[category as Category]?.toLowerCase() ?? category}`).join(', ');
  const latest = pending.slice(-3).reverse().map((row) => `• ${clip(row.title, 80)}`).join('\n');
  const n = pending.length;
  await notify({
    key: `digest:${date}`,
    kind: 'digest',
    category: 'system',
    severity: 'normal',
    title: `Daily digest: ${n} update${n === 1 ? '' : 's'}`,
    body: `${breakdown}\n${latest}`,
    url: '/admin/notifications?status=unread',
    verification: 'verified',
    details: { date, events: pending.map((row) => row.id) },
    force: true,
  });
  await pool.query(`UPDATE admin_alerts SET delivery = 'digested', delivery_reason = $2 WHERE id = ANY($1::uuid[])`,
    [pending.map((row) => row.id), `In the digest of ${date}.`]);
  return { digest: n };
}

/** The earliest moment held or retrying events need the engine again. */
export async function nextPendingDelivery(): Promise<Date | null> {
  const row = (await pool.query<{ at: Date | null }>(`SELECT MIN(deliver_after) AS at FROM admin_alerts
    WHERE delivery IN ('held', 'retry')`)).rows[0];
  return row?.at ? new Date(row.at) : null;
}
