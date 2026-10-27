import { randomUUID } from 'crypto';
import pool from '../db';
import { hasDatabaseConfig } from './database';
import { applyRoute, decideRoute, pushEvent, type DeliveryResult } from './notify-delivery';
import { effectiveSeverity, type SourceRouting } from './notify-rules';
import { loadNotificationSettings } from './notify-settings';
import { ensureAdminAlertTables, type AlertRow } from './notify-store';
import { isWebUrl, type Category, type Confidence, type Severity, type Verification } from '../../../src/lib/notificationModel';

export { hasDatabaseConfig } from './database';
export {
  alertsByKey, ensureAdminAlertTables, getVapidKeys, listDevices, recentAlerts, removeDevice, saveDevice,
} from './notify-store';
export type { DeliveryResult } from './notify-delivery';

// Admin phone alerts: the one entry point every event goes through. Bookings,
// payments and renewals, call and holiday reminders, website monitor findings
// and system health are all recorded in the alert log (the notification center at
// /admin/notifications) and pushed to each device the admin turned alerts on
// for in the MatBoss Admin app, as the notification settings allow.
//
// The alert key makes each event alert once, however many times a webhook or a
// retry reports it; an alert that reached no device is retried, by the next
// report and by the notification engine. Events that share a thread (one product's
// price, one page's offers) update a single entry instead of piling up.
//
// The VAPID key pair is generated on first use and kept in the database, so
// there is nothing to configure. Replacing it disconnects every device until
// alerts are turned on again from /admin.

const RETRY_AFTER_SECONDS = 30;
const MAX_HISTORY = 20;

export type AlertKind =
  | 'booking' | 'payment' | 'renewal' | 'holiday' | 'test' | 'meeting' | 'monitor' | 'system' | 'digest';

export interface AdminAlert {
  key: string;
  kind: AlertKind;
  title: string;
  body: string;
  url?: string;
  category?: Category;
  severity?: Severity;
  /** Lock-screen-safe wording, pushed instead of title and body while lock-screen detail is private. */
  push?: { title: string; body: string };
  /** Events with the same thread update one entry; `fingerprint` tells a real change from a repeat. */
  thread?: string;
  fingerprint?: string;
  /** An important state change (not orderable → orderable): bypasses cooldowns and rate limits. */
  transition?: boolean;
  source?: { id?: string; name?: string; url?: string; routing?: SourceRouting | null };
  verification?: Verification;
  confidence?: Confidence;
  occurredAt?: Date | null;
  effectiveAt?: Date | null;
  /** After this the alert is pointless (a reminder for a call that has started): not held or retried past it. */
  expiresAt?: Date | null;
  details?: Record<string, unknown>;
  /** The admin chose this severity for the source, so it may stay critical even when unverified. */
  explicitSeverity?: boolean;
  /** Push now, whatever the rules say (test alerts, the digest). */
  force?: boolean;
}

const DEFAULT_CATEGORY: Record<AlertKind, Category> = {
  booking: 'booking', meeting: 'booking', payment: 'payment', renewal: 'payment', holiday: 'holiday',
  test: 'system', monitor: 'website_change', system: 'system', digest: 'system',
};
const DEFAULT_SEVERITY: Record<AlertKind, Severity> = {
  booking: 'high', meeting: 'normal', payment: 'high', renewal: 'normal', holiday: 'normal',
  test: 'normal', monitor: 'normal', system: 'normal', digest: 'normal',
};
const DEFAULT_VERIFICATION: Partial<Record<AlertKind, Verification>> = {
  booking: 'verified', payment: 'verified', renewal: 'verified', holiday: 'scheduled', meeting: 'scheduled',
  test: 'verified', system: 'verified', digest: 'verified',
};

function prepare(alert: AdminAlert) {
  const verification = alert.verification ?? DEFAULT_VERIFICATION[alert.kind] ?? null;
  const severity = effectiveSeverity(alert.severity ?? DEFAULT_SEVERITY[alert.kind], verification ?? undefined, alert.explicitSeverity);
  return [
    alert.key, alert.kind, alert.title, alert.body, alert.category ?? DEFAULT_CATEGORY[alert.kind], severity,
    alert.push?.title ?? null, alert.push?.body ?? null, alert.url?.startsWith('/admin') ? alert.url : null,
    alert.thread ?? null, alert.fingerprint ?? null, alert.source?.id ?? null, alert.source?.name ?? null,
    isWebUrl(alert.source?.url) ? alert.source.url : null, verification, alert.confidence ?? null,
    JSON.stringify(alert.details ?? {}), alert.source?.routing ? JSON.stringify(alert.source.routing) : null,
    alert.occurredAt ?? null, alert.effectiveAt ?? null, alert.expiresAt ?? null,
  ];
}

const COLUMNS = `alert_key, kind, title, body, category, severity, push_title, push_body, url, thread_key, fingerprint,
  source_id, source_name, source_url, verification, confidence, details, routing, occurred_at, effective_at, expires_at`;

/** A newer state of an open thread updates its entry; null when there is no such entry. */
async function updateThread(alert: AdminAlert, now: Date): Promise<boolean | null> {
  const settings = await loadNotificationSettings();
  const existing = (await pool.query<AlertRow>(`SELECT * FROM admin_alerts WHERE thread_key = $1
      AND archived_at IS NULL AND dismissed_at IS NULL AND created_at > $2::timestamptz - make_interval(days => $3::int)
    ORDER BY created_at DESC LIMIT 1`, [alert.thread, now, settings.limits.dedupeDays])).rows[0];
  if (!existing) return null;
  if (alert.fingerprint && existing.fingerprint === alert.fingerprint) return true; // the same state, seen again
  const v = prepare(alert);
  const history = [{
    version: existing.version, at: new Date(existing.updated_at).toISOString(), title: existing.title, body: existing.body,
  }, ...(Array.isArray(existing.history) ? existing.history : [])].slice(0, MAX_HISTORY);
  const updated = (await pool.query<AlertRow>(`UPDATE admin_alerts SET title = $2, body = $3, severity = $4,
      push_title = $5, push_body = $6, fingerprint = $7, details = $8::jsonb, source_url = COALESCE($9, source_url),
      verification = COALESCE($10, verification), confidence = COALESCE($11, confidence),
      effective_at = COALESCE($12, effective_at), expires_at = $13, version = version + 1, history = $14::jsonb,
      updated_at = NOW(), read_at = NULL, acknowledged_at = NULL
    WHERE id = $1 RETURNING *`,
  [existing.id, v[2], v[3], v[5], v[6], v[7], v[10], v[16], v[13], v[14], v[15], v[19], v[20], JSON.stringify(history)])).rows[0];
  const route = await decideRoute(updated, settings, now, {
    isUpdate: true, transition: alert.transition, lastThreadPushAt: existing.last_push_at ? new Date(existing.last_push_at) : null,
  });
  return applyRoute(updated, route, settings, 'update');
}

/**
 * Records the event and alerts the admin's devices as the settings allow. Never throws.
 * Returns false when the event should be reported again later (it could not be
 * recorded, or no device received it); true once it is handled: pushed, held for
 * quiet hours, queued for the digest, or kept in the app.
 */
export async function notifyAdmin(alert: AdminAlert, now = new Date()): Promise<boolean> {
  if (!hasDatabaseConfig()) return true;
  try {
    await ensureAdminAlertTables();
    if (alert.thread) {
      const handled = await updateThread(alert, now);
      if (handled !== null) return handled;
    }
    const values = prepare(alert);
    // Claim the alert: a new key, or an earlier attempt that reached no device.
    const claimed = (await pool.query<AlertRow & { inserted: boolean }>(`INSERT INTO admin_alerts (${COLUMNS})
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17::jsonb, $18::jsonb, $19, $20, $21)
      ON CONFLICT (alert_key) DO UPDATE SET attempted_at = NOW()
        WHERE admin_alerts.needs_retry AND admin_alerts.attempted_at < NOW() - make_interval(secs => $22::int)
      RETURNING *, (xmax = 0) AS inserted`, [...values, RETRY_AFTER_SECONDS])).rows[0];
    if (!claimed) {
      const existing = (await pool.query('SELECT needs_retry FROM admin_alerts WHERE alert_key = $1', [alert.key])).rows[0];
      return !existing?.needs_retry;
    }
    const settings = await loadNotificationSettings();
    if (!claimed.inserted) return !(await pushEvent(claimed, settings, 'retry')).retry;
    const route = await decideRoute(claimed, settings, now, { force: alert.force, transition: alert.transition });
    return await applyRoute(claimed, route, settings);
  } catch (error) {
    console.error('Admin alert failed', alert.kind, error instanceof Error ? error.message : error);
    return false;
  }
}

export async function sendTestAlert(): Promise<DeliveryResult> {
  await ensureAdminAlertTables();
  const key = `test:${randomUUID()}`;
  const row = (await pool.query<AlertRow>(`INSERT INTO admin_alerts (alert_key, kind, title, body, category, severity, verification, url)
    VALUES ($1, 'test', $2, $3, 'system', 'normal', 'verified', '/admin') RETURNING *`,
  [key, 'MatBoss alerts are on', 'Test alert. Bookings, payments and the alerts you set up will show up here.'])).rows[0];
  const { retry: _retry, ...result } = await pushEvent(row, await loadNotificationSettings());
  return result;
}

// ─── Alert wording ────────────────────────────────────────────────────────────

const clean = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

function who(name: unknown, school: unknown): string {
  return [clean(name), clean(school)].filter(Boolean).join(' · ') || 'Someone';
}

export function formatMoney(minor: number, currency: string): string {
  const code = String(currency ?? '').toUpperCase();
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: code }).format(minor / 100);
  } catch {
    return `${(minor / 100).toFixed(2)} ${code}`.trim();
  }
}

/** A short, non-identifying reference for a lock screen: "…X7Ab". */
export const shortRef = (value: string) => (value.length > 8 ? `…${value.slice(-6)}` : value);

/** `key` identifies the booking request, so retries of the same booking alert once. */
export function bookingAlert(booking: {
  key: string; owner_name?: unknown; school_name?: unknown; start: Date; timeZone: string; late?: boolean;
}): AdminAlert {
  const when = new Intl.DateTimeFormat('en-US', {
    timeZone: booking.timeZone, weekday: 'short', month: 'short', day: 'numeric',
    hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
  }).format(booking.start);
  const late = booking.late ? '\nAlert delayed by a site error' : '';
  return {
    key: `booking:${booking.key}`,
    kind: 'booking',
    title: 'New call booked',
    body: `${who(booking.owner_name, booking.school_name)}\n${when}${late}`,
    push: { title: 'New call booked', body: `${when}${late}\nOpen MatBoss Admin for who booked.` },
    effectiveAt: booking.start,
    details: { start: booking.start.toISOString(), timeZone: booking.timeZone, late: Boolean(booking.late) },
  };
}

export function paymentAlert(payment: {
  key: string; owner_name?: unknown; school_name?: unknown; amountMinor: number; currency: string; method?: string;
  renewal?: boolean; provider?: string; reference?: string;
}): AdminAlert {
  const method = clean(payment.method);
  const label = payment.renewal ? 'Renewal paid' : 'Payment received';
  const title = `${label}: ${formatMoney(payment.amountMinor, payment.currency)}`;
  const reference = payment.reference ?? payment.key.split(':').slice(1).join(':');
  return {
    key: payment.key,
    kind: payment.renewal ? 'renewal' : 'payment',
    title,
    body: `${who(payment.owner_name, payment.school_name)}${method ? `\nPaid by ${method}` : ''}`,
    push: { title, body: [method ? `Paid by ${method}` : '', reference ? `Ref ${shortRef(reference)}` : ''].filter(Boolean).join(' · ') },
    details: {
      outcome: 'paid', amountMinor: payment.amountMinor, currency: String(payment.currency).toUpperCase(),
      provider: payment.provider ?? payment.key.split(':')[0], reference, method: method || null,
    },
  };
}

/** Payment problems and changes: failures, refunds, disputes, cancellations. */
export function paymentIssueAlert(issue: {
  key: string; title: string; detail?: string; severity: Severity; owner_name?: unknown; school_name?: unknown;
  amountMinor?: number | null; currency?: string | null; provider: string; reference: string; status: string;
}): AdminAlert {
  const amount = typeof issue.amountMinor === 'number' && issue.currency ? formatMoney(issue.amountMinor, issue.currency) : null;
  const title = amount ? `${issue.title}: ${amount}` : issue.title;
  const lines = [who(issue.owner_name, issue.school_name), issue.detail].filter(Boolean).join('\n');
  return {
    key: issue.key,
    kind: 'payment',
    category: 'payment',
    severity: issue.severity,
    title,
    body: lines,
    push: { title, body: [issue.detail, `Ref ${shortRef(issue.reference)}`].filter(Boolean).join(' · ') },
    verification: 'verified',
    details: {
      outcome: 'issue', provider: issue.provider, reference: issue.reference, status: issue.status,
      amountMinor: issue.amountMinor ?? null, currency: issue.currency ? issue.currency.toUpperCase() : null,
    },
  };
}
