import pool from '../db';
import { generateVapidKeys, type PushSubscriptionKeys, type VapidKeys } from './web-push';

// Storage for the admin notification engine: the alert log (every event the
// engine knows about, pushed or not), the per-device delivery log, the push
// devices and their VAPID key pair, and the scheduled jobs' heartbeats.
//
// admin_alerts predates the engine; its first version had only the alert text and
// delivery counts, so the newer columns are added in place and older rows are
// filed under their category and marked read.

export interface AlertRow {
  id: string;
  alert_key: string;
  kind: string;
  category: string;
  severity: string;
  title: string;
  body: string;
  push_title: string | null;
  push_body: string | null;
  url: string | null;
  thread_key: string | null;
  fingerprint: string | null;
  version: number;
  history: unknown[];
  source_id: string | null;
  source_name: string | null;
  source_url: string | null;
  verification: string | null;
  confidence: string | null;
  details: Record<string, any>;
  routing: Record<string, any> | null;
  created_at: Date;
  updated_at: Date;
  occurred_at: Date | null;
  effective_at: Date | null;
  expires_at: Date | null;
  attempted_at: Date;
  delivered: number;
  failed: number;
  needs_retry: boolean;
  delivery: string;
  delivery_reason: string | null;
  deliver_after: Date | null;
  push_count: number;
  last_push_at: Date | null;
  retry_count: number;
  escalations: number;
  read_at: Date | null;
  acknowledged_at: Date | null;
  archived_at: Date | null;
  dismissed_at: Date | null;
  emailed_at: Date | null;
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
    // The notification engine: categories, evidence, threads, routing and inbox state.
    await pool.query(`ALTER TABLE admin_alerts
      ADD COLUMN IF NOT EXISTS id UUID NOT NULL DEFAULT gen_random_uuid(),
      ADD COLUMN IF NOT EXISTS category TEXT,
      ADD COLUMN IF NOT EXISTS severity TEXT NOT NULL DEFAULT 'normal',
      ADD COLUMN IF NOT EXISTS push_title TEXT,
      ADD COLUMN IF NOT EXISTS push_body TEXT,
      ADD COLUMN IF NOT EXISTS url TEXT,
      ADD COLUMN IF NOT EXISTS thread_key TEXT,
      ADD COLUMN IF NOT EXISTS fingerprint TEXT,
      ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1,
      ADD COLUMN IF NOT EXISTS history JSONB NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS source_id TEXT,
      ADD COLUMN IF NOT EXISTS source_name TEXT,
      ADD COLUMN IF NOT EXISTS source_url TEXT,
      ADD COLUMN IF NOT EXISTS verification TEXT,
      ADD COLUMN IF NOT EXISTS confidence TEXT,
      ADD COLUMN IF NOT EXISTS details JSONB NOT NULL DEFAULT '{}'::jsonb,
      ADD COLUMN IF NOT EXISTS routing JSONB,
      ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      ADD COLUMN IF NOT EXISTS occurred_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS effective_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS delivery TEXT NOT NULL DEFAULT 'sent',
      ADD COLUMN IF NOT EXISTS delivery_reason TEXT,
      ADD COLUMN IF NOT EXISTS deliver_after TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS push_count INTEGER NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS last_push_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS retry_count INTEGER NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS escalations INTEGER NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS acknowledged_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS dismissed_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS emailed_at TIMESTAMPTZ`);
    // Alerts logged before the engine: file them by kind; they were already seen on the phone.
    await pool.query(`UPDATE admin_alerts SET
        category = CASE kind WHEN 'booking' THEN 'booking' WHEN 'payment' THEN 'payment' WHEN 'renewal' THEN 'payment'
          WHEN 'holiday' THEN 'holiday' ELSE 'system' END,
        severity = CASE kind WHEN 'booking' THEN 'high' WHEN 'payment' THEN 'high' ELSE 'normal' END,
        updated_at = created_at, last_push_at = CASE WHEN delivered > 0 THEN created_at END,
        push_count = CASE WHEN delivered > 0 THEN 1 ELSE 0 END, read_at = created_at
      WHERE category IS NULL`);
    await pool.query('CREATE UNIQUE INDEX IF NOT EXISTS admin_alerts_id_idx ON admin_alerts (id)');
    await pool.query('CREATE INDEX IF NOT EXISTS admin_alerts_created_idx ON admin_alerts (created_at DESC)');
    await pool.query('CREATE INDEX IF NOT EXISTS admin_alerts_thread_idx ON admin_alerts (thread_key, created_at DESC)');
    await pool.query(`CREATE INDEX IF NOT EXISTS admin_alerts_pending_idx ON admin_alerts (deliver_after)
      WHERE delivery IN ('held', 'retry')`);
    await pool.query(`CREATE TABLE IF NOT EXISTS admin_alert_deliveries (
      id BIGSERIAL PRIMARY KEY,
      alert_id UUID NOT NULL,
      channel TEXT NOT NULL,
      target TEXT NOT NULL DEFAULT '',
      status INTEGER,
      outcome TEXT NOT NULL,
      detail TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
    await pool.query('CREATE INDEX IF NOT EXISTS admin_alert_deliveries_alert_idx ON admin_alert_deliveries (alert_id, created_at)');
    await pool.query(`CREATE TABLE IF NOT EXISTS notification_jobs (
      name TEXT PRIMARY KEY,
      last_started_at TIMESTAMPTZ,
      last_finished_at TIMESTAMPTZ,
      last_success_at TIMESTAMPTZ,
      last_error TEXT,
      last_error_at TIMESTAMPTZ,
      last_summary JSONB,
      runs INTEGER NOT NULL DEFAULT 0,
      failures INTEGER NOT NULL DEFAULT 0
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
  return (await pool.query(`SELECT id, alert_key, kind, category, severity, title, body, created_at, delivered, failed, delivery
    FROM admin_alerts ORDER BY created_at DESC LIMIT $1`, [limit])).rows;
}

export async function alertsByKey(keys: string[]) {
  if (!keys.length) return [];
  await ensureAdminAlertTables();
  return (await pool.query<{ alert_key: string; created_at: Date; delivered: number; delivery: string }>(
    'SELECT alert_key, created_at, delivered, delivery FROM admin_alerts WHERE alert_key = ANY($1)', [keys])).rows;
}

export async function logDelivery(entry: {
  alertId: string; channel: 'push' | 'email'; target: string; status: number | null; outcome: string; detail?: string | null;
}): Promise<void> {
  await pool.query(`INSERT INTO admin_alert_deliveries (alert_id, channel, target, status, outcome, detail)
    VALUES ($1, $2, $3, $4, $5, $6)`,
  [entry.alertId, entry.channel, entry.target.slice(0, 120), entry.status, entry.outcome, entry.detail?.slice(0, 300) ?? null]);
}

// ─── Scheduled job heartbeats ─────────────────────────────────────────────────

export async function jobStarted(name: string): Promise<void> {
  await pool.query(`INSERT INTO notification_jobs (name, last_started_at, runs) VALUES ($1, NOW(), 1)
    ON CONFLICT (name) DO UPDATE SET last_started_at = NOW(), runs = notification_jobs.runs + 1`, [name]);
}

export async function jobFinished(name: string, summary: Record<string, unknown>, error?: string): Promise<void> {
  await pool.query(`UPDATE notification_jobs SET last_finished_at = NOW(), last_summary = $2::jsonb,
      last_success_at = CASE WHEN $3::text IS NULL THEN NOW() ELSE last_success_at END,
      last_error = COALESCE($3::text, last_error), last_error_at = CASE WHEN $3::text IS NULL THEN last_error_at ELSE NOW() END,
      failures = notification_jobs.failures + CASE WHEN $3::text IS NULL THEN 0 ELSE 1 END
    WHERE name = $1`, [name, JSON.stringify(summary), error ?? null]);
}

export async function listJobs() {
  await ensureAdminAlertTables();
  return (await pool.query(`SELECT name, last_started_at, last_finished_at, last_success_at, last_error, last_error_at,
    last_summary, runs, failures FROM notification_jobs ORDER BY name`)).rows;
}
