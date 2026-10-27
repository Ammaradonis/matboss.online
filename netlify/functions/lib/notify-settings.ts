import pool from '../db';
import {
  DEFAULT_NOTIFICATION_SETTINGS, parseNotificationSettings, type NotificationSettings,
} from '../../../src/lib/notificationModel';

// Notification preferences, edited at /admin/notification-settings and kept in
// one database row. Until the first save the defaults in notificationModel apply.
// Read fresh for every alert (one small row), so a save applies everywhere at once.

export interface StoredSettings {
  settings: NotificationSettings;
  saved: boolean;
  updatedAt: string | null;
}

let tablePromise: Promise<void> | undefined;
function ensureTable(): Promise<void> {
  if (!tablePromise) tablePromise = pool.query(`CREATE TABLE IF NOT EXISTS notification_settings (
      id SMALLINT PRIMARY KEY CHECK (id = 1),
      settings JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`).then(() => undefined, (error) => { tablePromise = undefined; throw error; });
  return tablePromise;
}

function fromRow(row: { settings: unknown; updated_at: Date | string } | undefined): StoredSettings {
  if (!row) return { settings: DEFAULT_NOTIFICATION_SETTINGS, saved: false, updatedAt: null };
  const parsed = parseNotificationSettings(row.settings);
  if (!parsed.ok) {
    console.error('Saved notification settings are invalid; using defaults:', parsed.error);
    return { settings: DEFAULT_NOTIFICATION_SETTINGS, saved: false, updatedAt: null };
  }
  return { settings: parsed.settings, saved: true, updatedAt: new Date(row.updated_at).toISOString() };
}

export async function loadStoredSettings(): Promise<StoredSettings> {
  await ensureTable();
  return fromRow((await pool.query('SELECT settings, updated_at FROM notification_settings WHERE id = 1')).rows[0]);
}

export async function loadNotificationSettings(): Promise<NotificationSettings> {
  return (await loadStoredSettings()).settings;
}

export async function saveNotificationSettings(settings: NotificationSettings): Promise<StoredSettings> {
  await ensureTable();
  return fromRow((await pool.query(`INSERT INTO notification_settings (id, settings, updated_at) VALUES (1, $1, NOW())
    ON CONFLICT (id) DO UPDATE SET settings = EXCLUDED.settings, updated_at = NOW()
    RETURNING settings, updated_at`, [JSON.stringify(settings)])).rows[0]);
}
