import pool from '../db';
import type { MonitorInput } from '../../../src/lib/monitorModel';
import type { Snapshot } from './monitor-extract';
import type { Seen } from './monitor-diff';

// Storage for the website monitors: the monitors themselves with their check
// state, a short log of recent checks, the feed items each feed monitor has
// seen, robots.txt copies (monitor-robots) and watch windows: announced preorder,
// launch or event times that boost checking and send reminders once confirmed.

export interface MonitorRow {
  id: string;
  name: string;
  url: string;
  kind: string;
  brand: string;
  official: boolean;
  category: string;
  purpose: string;
  region: string | null;
  language: string | null;
  currency: string | null;
  time_zone: string | null;
  enabled: boolean;
  interval_minutes: number;
  adaptive: boolean;
  mode: string;
  selector: string | null;
  options: MonitorInput['options'];
  routing: MonitorInput['routing'];
  preset: string | null;
  created_at: Date;
  updated_at: Date;
  baseline: { snapshot: Snapshot; seen: Seen | null } | null;
  baseline_at: Date | null;
  etag: string | null;
  last_modified: string | null;
  content_hash: string | null;
  final_url: string | null;
  last_checked_at: Date | null;
  last_success_at: Date | null;
  last_changed_at: Date | null;
  next_check_at: Date;
  last_status: number | null;
  last_outcome: string | null;
  last_error: string | null;
  consecutive_failures: number;
  unchanged_checks: number;
  check_count: number;
  lock_until: Date | null;
}

export interface WindowRow {
  id: string;
  brand: string;
  region: string | null;
  title: string;
  starts_at: Date;
  ends_at: Date;
  status: 'suggested' | 'confirmed' | 'dismissed';
  verification: 'official' | 'manual';
  time_known: boolean;
  source_url: string | null;
  monitor_id: string | null;
  evidence: string | null;
  dedupe_key: string | null;
  created_at: Date;
  updated_at: Date;
}

let tablesPromise: Promise<void> | undefined;
export function ensureMonitorTables(): Promise<void> {
  if (!tablesPromise) tablesPromise = (async () => {
    await pool.query(`CREATE TABLE IF NOT EXISTS site_monitors (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name TEXT NOT NULL,
      url TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'auto',
      brand TEXT NOT NULL DEFAULT 'other',
      official BOOLEAN NOT NULL DEFAULT TRUE,
      category TEXT NOT NULL DEFAULT 'website_change',
      purpose TEXT NOT NULL DEFAULT '',
      region TEXT,
      language TEXT,
      currency TEXT,
      time_zone TEXT,
      enabled BOOLEAN NOT NULL DEFAULT TRUE,
      interval_minutes INTEGER NOT NULL DEFAULT 60,
      adaptive BOOLEAN NOT NULL DEFAULT TRUE,
      mode TEXT NOT NULL DEFAULT 'auto',
      selector TEXT,
      options JSONB NOT NULL DEFAULT '{}'::jsonb,
      routing JSONB NOT NULL DEFAULT '{}'::jsonb,
      preset TEXT UNIQUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      baseline JSONB,
      baseline_at TIMESTAMPTZ,
      etag TEXT,
      last_modified TEXT,
      content_hash TEXT,
      final_url TEXT,
      last_checked_at TIMESTAMPTZ,
      last_success_at TIMESTAMPTZ,
      last_changed_at TIMESTAMPTZ,
      next_check_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_status INTEGER,
      last_outcome TEXT,
      last_error TEXT,
      consecutive_failures INTEGER NOT NULL DEFAULT 0,
      unchanged_checks INTEGER NOT NULL DEFAULT 0,
      check_count INTEGER NOT NULL DEFAULT 0,
      lock_until TIMESTAMPTZ
    )`);
    await pool.query('CREATE INDEX IF NOT EXISTS site_monitors_due_idx ON site_monitors (next_check_at) WHERE enabled');
    await pool.query(`CREATE TABLE IF NOT EXISTS site_monitor_checks (
      id BIGSERIAL PRIMARY KEY,
      monitor_id UUID NOT NULL REFERENCES site_monitors(id) ON DELETE CASCADE,
      checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      outcome TEXT NOT NULL,
      http_status INTEGER,
      duration_ms INTEGER,
      bytes INTEGER,
      content_hash TEXT,
      findings JSONB NOT NULL DEFAULT '[]'::jsonb,
      error TEXT
    )`);
    await pool.query('CREATE INDEX IF NOT EXISTS site_monitor_checks_idx ON site_monitor_checks (monitor_id, checked_at DESC)');
    await pool.query(`CREATE TABLE IF NOT EXISTS site_monitor_items (
      monitor_id UUID NOT NULL REFERENCES site_monitors(id) ON DELETE CASCADE,
      item_key TEXT NOT NULL,
      title TEXT NOT NULL,
      link TEXT,
      published_at TIMESTAMPTZ,
      first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (monitor_id, item_key)
    )`);
    await pool.query(`CREATE TABLE IF NOT EXISTS site_monitor_windows (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      brand TEXT NOT NULL,
      region TEXT,
      title TEXT NOT NULL,
      starts_at TIMESTAMPTZ NOT NULL,
      ends_at TIMESTAMPTZ NOT NULL,
      status TEXT NOT NULL DEFAULT 'suggested',
      verification TEXT NOT NULL DEFAULT 'official',
      time_known BOOLEAN NOT NULL DEFAULT TRUE,
      source_url TEXT,
      monitor_id UUID REFERENCES site_monitors(id) ON DELETE SET NULL,
      evidence TEXT,
      dedupe_key TEXT UNIQUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
  })().catch(error => { tablesPromise = undefined; throw error; });
  return tablesPromise;
}

const INPUT_COLUMNS = `name, url, kind, brand, official, category, purpose, region, language, currency, time_zone, enabled,
  interval_minutes, adaptive, mode, selector, options, routing`;

function inputValues(input: MonitorInput) {
  return [input.name, input.url, input.kind, input.brand, input.official, input.category, input.purpose, input.region,
    input.language, input.currency, input.timeZone, input.enabled, input.intervalMinutes, input.adaptive, input.mode,
    input.selector, JSON.stringify(input.options), JSON.stringify(input.routing)];
}

export async function listMonitors(): Promise<MonitorRow[]> {
  await ensureMonitorTables();
  return (await pool.query<MonitorRow>('SELECT * FROM site_monitors ORDER BY brand, name')).rows;
}

export async function getMonitor(id: string): Promise<MonitorRow | null> {
  await ensureMonitorTables();
  return (await pool.query<MonitorRow>('SELECT * FROM site_monitors WHERE id = $1', [id])).rows[0] ?? null;
}

export async function createMonitor(input: MonitorInput, preset: string | null = null): Promise<MonitorRow | null> {
  await ensureMonitorTables();
  return (await pool.query<MonitorRow>(`INSERT INTO site_monitors (${INPUT_COLUMNS}, preset)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17::jsonb, $18::jsonb, $19)
    ON CONFLICT (preset) DO NOTHING RETURNING *`, [...inputValues(input), preset])).rows[0] ?? null;
}

/** Saves edits. A changed address, section or kind needs a new baseline, so the next check starts over. */
export async function updateMonitor(id: string, input: MonitorInput): Promise<MonitorRow | null> {
  await ensureMonitorTables();
  return (await pool.query<MonitorRow>(`UPDATE site_monitors SET
      baseline = CASE WHEN url <> $2 OR mode <> $15 OR COALESCE(selector, '') <> COALESCE($16, '') OR kind <> $3
        OR options->'ignorePatterns' IS DISTINCT FROM $17::jsonb->'ignorePatterns' THEN NULL ELSE baseline END,
      etag = CASE WHEN url <> $2 THEN NULL ELSE etag END,
      last_modified = CASE WHEN url <> $2 THEN NULL ELSE last_modified END,
      name = $1, url = $2, kind = $3, brand = $4, official = $5, category = $6, purpose = $7, region = $8, language = $9,
      currency = $10, time_zone = $11, enabled = $12, interval_minutes = $13, adaptive = $14, mode = $15, selector = $16,
      options = $17::jsonb, routing = $18::jsonb, updated_at = NOW(),
      next_check_at = LEAST(next_check_at, NOW() + make_interval(mins => $13::int))
    WHERE id = $19 RETURNING *`, [...inputValues(input), id])).rows[0] ?? null;
}

export async function setMonitorEnabled(id: string, enabled: boolean): Promise<MonitorRow | null> {
  await ensureMonitorTables();
  return (await pool.query<MonitorRow>(`UPDATE site_monitors SET enabled = $2, updated_at = NOW(),
      next_check_at = CASE WHEN $2 THEN NOW() ELSE next_check_at END, consecutive_failures = CASE WHEN $2 THEN 0 ELSE consecutive_failures END
    WHERE id = $1 RETURNING *`, [id, enabled])).rows[0] ?? null;
}

/** Forgets what the monitor has seen; the next check takes a fresh baseline without alerts. */
export async function resetBaseline(id: string): Promise<MonitorRow | null> {
  await ensureMonitorTables();
  await pool.query('DELETE FROM site_monitor_items WHERE monitor_id = $1', [id]);
  return (await pool.query<MonitorRow>(`UPDATE site_monitors SET baseline = NULL, baseline_at = NULL, etag = NULL,
      last_modified = NULL, content_hash = NULL, unchanged_checks = 0, next_check_at = NOW(), updated_at = NOW()
    WHERE id = $1 RETURNING *`, [id])).rows[0] ?? null;
}

export async function deleteMonitor(id: string): Promise<boolean> {
  await ensureMonitorTables();
  return (await pool.query('DELETE FROM site_monitors WHERE id = $1 RETURNING id', [id])).rows.length > 0;
}

export async function recentChecks(monitorId: string, limit = 15) {
  await ensureMonitorTables();
  return (await pool.query(`SELECT checked_at, outcome, http_status, duration_ms, bytes, findings, error
    FROM site_monitor_checks WHERE monitor_id = $1 ORDER BY checked_at DESC LIMIT $2`, [monitorId, limit])).rows;
}

// ─── Watch windows ────────────────────────────────────────────────────────────

export async function listWindows(includePast = false): Promise<WindowRow[]> {
  await ensureMonitorTables();
  return (await pool.query<WindowRow>(`SELECT * FROM site_monitor_windows
    WHERE status <> 'dismissed' AND ($1 OR ends_at > NOW()) ORDER BY starts_at`, [includePast])).rows;
}

/** Suggests a window from an announced date; the same announcement is suggested once. */
export async function suggestWindow(window: {
  brand: string; region: string | null; title: string; startsAt: Date; timeKnown: boolean; sourceUrl: string | null;
  monitorId: string | null; evidence: string; dedupeKey: string;
}): Promise<WindowRow | null> {
  await ensureMonitorTables();
  // Without a time, watch the whole day.
  const endsAt = new Date(window.startsAt.getTime() + (window.timeKnown ? 3 : 24) * 3_600_000);
  return (await pool.query<WindowRow>(`INSERT INTO site_monitor_windows
      (brand, region, title, starts_at, ends_at, status, verification, time_known, source_url, monitor_id, evidence, dedupe_key)
    VALUES ($1, $2, $3, $4, $5, 'suggested', 'official', $6, $7, $8, $9, $10)
    ON CONFLICT (dedupe_key) DO NOTHING RETURNING *`,
  [window.brand, window.region, window.title.slice(0, 200), window.startsAt, endsAt, window.timeKnown, window.sourceUrl,
    window.monitorId, window.evidence.slice(0, 400), window.dedupeKey])).rows[0] ?? null;
}

export async function createManualWindow(window: { brand: string; region: string | null; title: string; startsAt: Date; endsAt: Date }) {
  await ensureMonitorTables();
  return (await pool.query<WindowRow>(`INSERT INTO site_monitor_windows (brand, region, title, starts_at, ends_at, status, verification)
    VALUES ($1, $2, $3, $4, $5, 'confirmed', 'manual') RETURNING *`,
  [window.brand, window.region, window.title.slice(0, 200), window.startsAt, window.endsAt])).rows[0];
}

export async function setWindowStatus(id: string, status: 'confirmed' | 'dismissed'): Promise<WindowRow | null> {
  await ensureMonitorTables();
  return (await pool.query<WindowRow>(`UPDATE site_monitor_windows SET status = $2, updated_at = NOW() WHERE id = $1 RETURNING *`,
    [id, status])).rows[0] ?? null;
}

/** Confirmed windows that are running or about to start (`leadMinutes` ahead). */
export async function activeWindows(now: Date, leadMinutes: number): Promise<WindowRow[]> {
  await ensureMonitorTables();
  return (await pool.query<WindowRow>(`SELECT * FROM site_monitor_windows WHERE status = 'confirmed'
    AND starts_at - make_interval(mins => $2::int) <= $1 AND ends_at > $1`, [now, leadMinutes])).rows;
}

export async function upcomingConfirmedWindows(now: Date, horizonMinutes: number): Promise<WindowRow[]> {
  await ensureMonitorTables();
  return (await pool.query<WindowRow>(`SELECT * FROM site_monitor_windows WHERE status = 'confirmed'
    AND starts_at > $1 AND starts_at <= $1 + make_interval(mins => $2::int) ORDER BY starts_at`, [now, horizonMinutes])).rows;
}
