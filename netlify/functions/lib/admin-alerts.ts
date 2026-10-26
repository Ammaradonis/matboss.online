import { randomUUID } from 'crypto';
import pool from '../db';
import { hasDatabaseConfig } from './database';
import { generateVapidKeys, sendWebPush, type PushSubscriptionKeys, type VapidKeys } from './web-push';

export { hasDatabaseConfig } from './database';

// Admin phone alerts: every booked call, checkout payment and renewal charge, and
// a reminder a week before each Vienna public holiday (lib/vienna-holidays), is
// pushed to each device the admin turned alerts on for in the MatBoss Admin app.
// The alert key makes each event alert once, however many times a webhook or a
// retry reports it; an alert that reached no device is retried by the next report.
//
// The VAPID key pair is generated on first use and kept in the database, so
// there is nothing to configure. Replacing it disconnects every device until
// alerts are turned on again from /admin.

const VAPID_SUBJECT = 'https://matboss.online/admin';
const RETRY_AFTER_SECONDS = 30;

export type AlertKind = 'booking' | 'payment' | 'renewal' | 'holiday' | 'test';

export interface AdminAlert {
  key: string;
  kind: AlertKind;
  title: string;
  body: string;
  url?: string;
}

export interface DeliveryResult {
  devices: number;
  delivered: number;
  failed: number;
}

let tablesPromise: Promise<void> | undefined;
export function ensureAdminAlertTables(): Promise<void> {
  if (!tablesPromise) tablesPromise = (async () => {
    await pool.query(`CREATE TABLE IF NOT EXISTS admin_push_keys (
      id SMALLINT PRIMARY KEY CHECK (id = 1),
      public_key TEXT NOT NULL,
      private_key TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
    await pool.query(`CREATE TABLE IF NOT EXISTS admin_push_devices (
      endpoint TEXT PRIMARY KEY,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      label TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_success_at TIMESTAMPTZ,
      last_failure_at TIMESTAMPTZ,
      last_status INTEGER
    )`);
    await pool.query(`CREATE TABLE IF NOT EXISTS admin_alerts (
      alert_key TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      delivered INTEGER NOT NULL DEFAULT 0,
      failed INTEGER NOT NULL DEFAULT 0,
      needs_retry BOOLEAN NOT NULL DEFAULT FALSE
    )`);
    // Retry tracking; the first deployed version of the table predates it.
    await pool.query(`ALTER TABLE admin_alerts
      ADD COLUMN IF NOT EXISTS attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      ADD COLUMN IF NOT EXISTS needs_retry BOOLEAN NOT NULL DEFAULT FALSE`);
  })().catch(error => { tablesPromise = undefined; throw error; });
  return tablesPromise;
}

export async function getVapidKeys(): Promise<VapidKeys> {
  await ensureAdminAlertTables();
  const read = async () => (await pool.query<{ public_key: string; private_key: string }>(
    'SELECT public_key, private_key FROM admin_push_keys WHERE id = 1',
  )).rows[0];
  let row = await read();
  if (!row) {
    const generated = generateVapidKeys();
    // Concurrent first requests both insert; whichever lands first is kept.
    await pool.query(`INSERT INTO admin_push_keys (id, public_key, private_key) VALUES (1, $1, $2)
      ON CONFLICT (id) DO NOTHING`, [generated.publicKey, generated.privateKey]);
    row = await read();
  }
  return { publicKey: row.public_key, privateKey: row.private_key };
}

export async function saveDevice(subscription: PushSubscriptionKeys, label: string): Promise<void> {
  await ensureAdminAlertTables();
  await pool.query(`INSERT INTO admin_push_devices (endpoint, p256dh, auth, label) VALUES ($1, $2, $3, $4)
    ON CONFLICT (endpoint) DO UPDATE SET p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, label = EXCLUDED.label`,
  [subscription.endpoint, subscription.p256dh, subscription.auth, label]);
}

export async function removeDevice(endpoint: string): Promise<void> {
  await ensureAdminAlertTables();
  await pool.query('DELETE FROM admin_push_devices WHERE endpoint = $1', [endpoint]);
}

export async function listDevices() {
  await ensureAdminAlertTables();
  return (await pool.query(`SELECT endpoint, label, created_at, last_success_at, last_failure_at, last_status
    FROM admin_push_devices ORDER BY created_at`)).rows;
}

export async function recentAlerts(limit = 25) {
  await ensureAdminAlertTables();
  return (await pool.query(`SELECT alert_key, kind, title, body, created_at, delivered, failed
    FROM admin_alerts ORDER BY created_at DESC LIMIT $1`, [limit])).rows;
}

export async function alertsByKey(keys: string[]) {
  if (!keys.length) return [];
  await ensureAdminAlertTables();
  return (await pool.query<{ alert_key: string; created_at: Date; delivered: number }>(
    'SELECT alert_key, created_at, delivered FROM admin_alerts WHERE alert_key = ANY($1)', [keys])).rows;
}

/** Sends the alert to every device. Returns false when no device got it and a retry could help. */
async function deliver(alert: AdminAlert): Promise<DeliveryResult & { retry: boolean }> {
  const keys = await getVapidKeys();
  const devices = (await pool.query<PushSubscriptionKeys>('SELECT endpoint, p256dh, auth FROM admin_push_devices')).rows;
  const payload = JSON.stringify({
    title: alert.title, body: alert.body, kind: alert.kind, tag: alert.key,
    url: alert.url ?? '/admin', sentAt: new Date().toISOString(),
  });

  const outcomes = await Promise.all(devices.map(async (device): Promise<'ok' | 'gone' | 'error'> => {
    let status = 0;
    try {
      status = await sendWebPush(device, payload, keys, VAPID_SUBJECT);
    } catch (error) {
      console.error('Admin push request failed', error instanceof Error ? error.message : error);
    }
    if (status === 404 || status === 410) {
      // The browser dropped this subscription (app uninstalled, site data cleared).
      await pool.query('DELETE FROM admin_push_devices WHERE endpoint = $1', [device.endpoint]);
      return 'gone';
    }
    const ok = status >= 200 && status < 300;
    await pool.query(`UPDATE admin_push_devices SET last_status = $2,
        last_success_at = CASE WHEN $3::boolean THEN NOW() ELSE last_success_at END,
        last_failure_at = CASE WHEN $3::boolean THEN last_failure_at ELSE NOW() END
      WHERE endpoint = $1`, [device.endpoint, status, ok]);
    if (!ok) console.error('Admin push rejected', status, new URL(device.endpoint).host);
    return ok ? 'ok' : 'error';
  }));

  const delivered = outcomes.filter(o => o === 'ok').length;
  const retry = delivered === 0 && outcomes.includes('error');
  const result = { devices: devices.length, delivered, failed: outcomes.length - delivered, retry };
  await pool.query('UPDATE admin_alerts SET delivered = $2, failed = $3, needs_retry = $4 WHERE alert_key = $1',
    [alert.key, result.delivered, result.failed, retry]);
  return result;
}

/**
 * Pushes the alert to every admin device, once per alert key. Never throws.
 * Returns false when the alert should be reported again later (it could not be
 * recorded, or no device received it); true once it is delivered or nothing is left to do.
 */
export async function notifyAdmin(alert: AdminAlert): Promise<boolean> {
  if (!hasDatabaseConfig()) return true;
  try {
    await ensureAdminAlertTables();
    // Claim the alert: a new key, or an earlier attempt that reached no device.
    const claimed = await pool.query(`INSERT INTO admin_alerts (alert_key, kind, title, body) VALUES ($1, $2, $3, $4)
      ON CONFLICT (alert_key) DO UPDATE SET attempted_at = NOW()
        WHERE admin_alerts.needs_retry AND admin_alerts.attempted_at < NOW() - make_interval(secs => $5::int)
      RETURNING alert_key`, [alert.key, alert.kind, alert.title, alert.body, RETRY_AFTER_SECONDS]);
    if (!claimed.rows.length) {
      const existing = (await pool.query('SELECT needs_retry FROM admin_alerts WHERE alert_key = $1', [alert.key])).rows[0];
      return !existing?.needs_retry;
    }
    return !(await deliver(alert)).retry;
  } catch (error) {
    console.error('Admin alert failed', alert.kind, error instanceof Error ? error.message : error);
    return false;
  }
}

export async function sendTestAlert(): Promise<DeliveryResult> {
  const alert: AdminAlert = {
    key: `test:${randomUUID()}`,
    kind: 'test',
    title: 'MatBoss alerts are on',
    body: 'Test alert. New bookings and payments will show up here.',
  };
  await ensureAdminAlertTables();
  await pool.query('INSERT INTO admin_alerts (alert_key, kind, title, body) VALUES ($1, $2, $3, $4)',
    [alert.key, alert.kind, alert.title, alert.body]);
  const { retry: _retry, ...result } = await deliver(alert);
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

/** `key` identifies the booking request, so retries of the same booking alert once. */
export function bookingAlert(booking: {
  key: string; owner_name?: unknown; school_name?: unknown; start: Date; timeZone: string; late?: boolean;
}): AdminAlert {
  const when = new Intl.DateTimeFormat('en-US', {
    timeZone: booking.timeZone, weekday: 'short', month: 'short', day: 'numeric',
    hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
  }).format(booking.start);
  return {
    key: `booking:${booking.key}`,
    kind: 'booking',
    title: 'New call booked',
    body: `${who(booking.owner_name, booking.school_name)}\n${when}${booking.late ? '\nAlert delayed by a site error' : ''}`,
  };
}

export function paymentAlert(payment: {
  key: string; owner_name?: unknown; school_name?: unknown; amountMinor: number; currency: string; method?: string;
  renewal?: boolean;
}): AdminAlert {
  const method = clean(payment.method);
  const label = payment.renewal ? 'Renewal paid' : 'Payment received';
  return {
    key: payment.key,
    kind: payment.renewal ? 'renewal' : 'payment',
    title: `${label}: ${formatMoney(payment.amountMinor, payment.currency)}`,
    body: `${who(payment.owner_name, payment.school_name)}${method ? `\nPaid by ${method}` : ''}`,
  };
}
