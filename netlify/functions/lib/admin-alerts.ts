import { randomUUID } from 'crypto';
import pool from '../db';
import { generateVapidKeys, sendWebPush, type PushSubscriptionKeys, type VapidKeys } from './web-push';

// Admin phone alerts: every booked call and successful payment is pushed to
// each device the admin turned alerts on for in /admin. The alert key makes
// each event notify once, however many times a webhook or retry reports it.
//
// The VAPID key pair is generated on first use and kept in the database, so
// there is nothing to configure. Replacing it disconnects every device until
// alerts are turned on again from /admin.

const VAPID_SUBJECT = 'https://matboss.online/admin';

export type AlertKind = 'booking' | 'payment' | 'test';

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

export function hasDatabaseConfig(): boolean {
  return Boolean(
    process.env.DATABASE_URL
    || process.env.DB_HOST
    || process.env.DB_NAME
    || process.env.DB_USER
    || process.env.DB_PASSWORD,
  );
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
      delivered INTEGER NOT NULL DEFAULT 0,
      failed INTEGER NOT NULL DEFAULT 0
    )`);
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

async function deliver(alert: AdminAlert): Promise<DeliveryResult> {
  const keys = await getVapidKeys();
  const devices = (await pool.query<PushSubscriptionKeys>('SELECT endpoint, p256dh, auth FROM admin_push_devices')).rows;
  const payload = JSON.stringify({
    title: alert.title, body: alert.body, kind: alert.kind, tag: alert.key,
    url: alert.url ?? '/admin', sentAt: new Date().toISOString(),
  });

  const outcomes = await Promise.all(devices.map(async (device) => {
    let status = 0;
    try {
      status = await sendWebPush(device, payload, keys, VAPID_SUBJECT);
    } catch (error) {
      console.error('Admin push request failed', error instanceof Error ? error.message : error);
    }
    if (status === 404 || status === 410) {
      // The browser dropped this subscription (app uninstalled, site data cleared).
      await pool.query('DELETE FROM admin_push_devices WHERE endpoint = $1', [device.endpoint]);
      return false;
    }
    const ok = status >= 200 && status < 300;
    await pool.query(`UPDATE admin_push_devices SET last_status = $2,
        last_success_at = CASE WHEN $3::boolean THEN NOW() ELSE last_success_at END,
        last_failure_at = CASE WHEN $3::boolean THEN last_failure_at ELSE NOW() END
      WHERE endpoint = $1`, [device.endpoint, status, ok]);
    if (!ok) console.error('Admin push rejected', status, new URL(device.endpoint).host);
    return ok;
  }));

  const result = {
    devices: devices.length,
    delivered: outcomes.filter(Boolean).length,
    failed: outcomes.filter(ok => !ok).length,
  };
  await pool.query('UPDATE admin_alerts SET delivered = $2, failed = $3 WHERE alert_key = $1',
    [alert.key, result.delivered, result.failed]);
  return result;
}

async function recordAlert(alert: AdminAlert): Promise<boolean> {
  await ensureAdminAlertTables();
  const inserted = await pool.query(`INSERT INTO admin_alerts (alert_key, kind, title, body) VALUES ($1, $2, $3, $4)
    ON CONFLICT (alert_key) DO NOTHING RETURNING alert_key`, [alert.key, alert.kind, alert.title, alert.body]);
  return inserted.rows.length > 0;
}

/** Pushes the alert to every admin device, once per alert key. Never throws. */
export async function notifyAdmin(alert: AdminAlert): Promise<void> {
  if (!hasDatabaseConfig()) return;
  try {
    if (await recordAlert(alert)) await deliver(alert);
  } catch (error) {
    console.error('Admin alert failed', alert.kind, error instanceof Error ? error.message : error);
  }
}

export async function sendTestAlert(): Promise<DeliveryResult> {
  const alert: AdminAlert = {
    key: `test:${randomUUID()}`,
    kind: 'test',
    title: 'MatBoss alerts are on',
    body: 'Test alert. New bookings and payments will show up here.',
  };
  await recordAlert(alert);
  return deliver(alert);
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

/** Slot date (YYYY-MM-DD) and start (HH:MM) are in the Pacific booking schedule. */
export function bookingAlert(booking: {
  owner_name?: unknown; school_name?: unknown; slot_date: string; start_time: string;
}): AdminAlert {
  const [hours, minutes] = booking.start_time.split(':').map(Number);
  const day = new Date(`${booking.slot_date}T12:00:00Z`).toLocaleDateString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC',
  });
  const time = `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${hours >= 12 ? 'PM' : 'AM'}`;
  return {
    key: `booking:${randomUUID()}`,
    kind: 'booking',
    title: 'New call booked',
    body: `${who(booking.owner_name, booking.school_name)}\n${day} · ${time} Pacific`,
  };
}

export function paymentAlert(payment: {
  key: string; owner_name?: unknown; school_name?: unknown; amountMinor: number; currency: string; method?: string;
}): AdminAlert {
  const method = clean(payment.method);
  return {
    key: payment.key,
    kind: 'payment',
    title: `Payment received: ${formatMoney(payment.amountMinor, payment.currency)}`,
    body: `${who(payment.owner_name, payment.school_name)}${method ? `\nPaid by ${method}` : ''}`,
  };
}
