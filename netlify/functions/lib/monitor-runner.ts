import { createHash } from 'crypto';
import pool from '../db';
import { notifyAdmin, type AdminAlert } from './admin-alerts';
import { diffFeed, diffPage, emptySeen, remember, type Finding, type MonitorContext } from './monitor-diff';
import { extract, type FeedSnapshot, type PageSnapshot, type Snapshot } from './monitor-extract';
import { politeFetch, type FetchResult } from './monitor-fetch';
import { regionPresets } from './monitor-presets';
import {
  activeWindows, createMonitor, ensureMonitorTables, suggestWindow, type MonitorRow, type WindowRow,
} from './monitor-store';
import { ensureAdminAlertTables, jobFinished, jobStarted } from './notify-store';
import {
  BOOST_INTERVAL_MINUTES, MAX_INTERVAL_MINUTES, MIN_INTERVAL_MINUTES, type MonitorInput,
} from '../../../src/lib/monitorModel';
import type { Category, NotificationSettings, ShoppingRegion } from '../../../src/lib/notificationModel';

// Runs the website monitors: each due monitor is fetched politely, compared
// with its last snapshot, and every finding goes through the notification
// engine. A monitor's first successful check only records a baseline.
//
// Scheduling adapts: a monitor whose page has not changed for a long while is
// checked less often (at most 3× its interval), one that fails backs off
// exponentially (honouring Retry-After), and during a confirmed preorder or
// launch window the brand's monitors are checked every 5 minutes. Requests to one
// site are made one at a time, a few sites in parallel, within the run's time budget.

const FAILURES_BEFORE_ALERT = 3;
const BOOST_LEAD_MINUTES = 30;
const SITE_PAUSE_MS = 1500;
const PARALLEL_SITES = 3;
const KEEP_CHECKS = 50;
const KEEP_FEED_ITEMS = 1000;

export interface CheckSummary {
  id: string;
  name: string;
  outcome: string;
  findings: number;
  error: string | null;
}

const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('base64url').slice(0, 12);
const host = (url: string) => {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
};
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function contextFor(row: MonitorRow, settings: NotificationSettings): MonitorContext {
  return {
    id: row.id, name: row.name, url: row.final_url ?? row.url, brand: row.brand, official: row.official,
    category: row.category as Category, region: row.region, preferredRegion: settings.shoppingRegion,
    timeZone: row.time_zone ?? settings.timeZone, minChangeChars: row.options?.minChangeChars ?? 80,
    includeKeywords: row.options?.includeKeywords ?? [], excludeKeywords: row.options?.excludeKeywords ?? [],
  };
}

function windowMatches(window: WindowRow, row: MonitorRow): boolean {
  return window.brand === row.brand && (!window.region || !row.region || window.region === row.region);
}

/** When to check again, given how this check went. */
export function nextCheckAt(row: MonitorRow, result: { ok: boolean; failures: number; unchanged: number; retryAfterSeconds: number | null },
  windows: WindowRow[], now: Date, random = Math.random): Date {
  const matching = windows.filter((w) => windowMatches(w, row));
  const boosted = matching.some((w) => new Date(w.starts_at).getTime() - BOOST_LEAD_MINUTES * 60_000 <= now.getTime()
    && new Date(w.ends_at).getTime() > now.getTime());
  if (boosted && result.ok) return new Date(now.getTime() + BOOST_INTERVAL_MINUTES * 60_000);
  const base = Math.min(Math.max(row.interval_minutes, MIN_INTERVAL_MINUTES), MAX_INTERVAL_MINUTES);
  let minutes: number;
  if (!result.ok) {
    minutes = Math.min(base * 2 ** Math.max(0, result.failures - 1), MAX_INTERVAL_MINUTES);
    if (result.retryAfterSeconds) minutes = Math.min(Math.max(minutes, result.retryAfterSeconds / 60), MAX_INTERVAL_MINUTES);
  } else {
    // Quiet pages slow down gently: ×2 after a day's worth of unchanged checks, ×3 after four.
    const factor = !row.adaptive ? 1 : result.unchanged >= 96 ? 3 : result.unchanged >= 24 ? 2 : 1;
    minutes = Math.min(base * factor, MAX_INTERVAL_MINUTES);
  }
  const jittered = minutes * (0.9 + random() * 0.2);
  let next = now.getTime() + jittered * 60_000;
  // Wake up in time for a confirmed window's boost.
  for (const window of matching) {
    const boostAt = new Date(window.starts_at).getTime() - BOOST_LEAD_MINUTES * 60_000;
    if (boostAt > now.getTime() && boostAt < next) next = boostAt;
  }
  return new Date(next);
}

function alertFor(finding: Finding, row: MonitorRow, now: Date): AdminAlert {
  const group = ['preorder_open', 'orderable', 'sold_out'].includes(finding.type) ? 'availability' : finding.type;
  const thread = `monitor:${row.id}:${group}:${finding.subject}`;
  const explicit = Boolean(row.routing?.severity);
  return {
    key: `${thread}:${digest(finding.fingerprint)}:${now.getTime()}`,
    kind: 'monitor',
    category: finding.category,
    severity: explicit ? row.routing.severity! : finding.severity,
    explicitSeverity: explicit,
    title: finding.title,
    body: finding.body,
    thread,
    fingerprint: finding.fingerprint,
    transition: finding.transition,
    verification: finding.verification,
    confidence: finding.confidence,
    effectiveAt: finding.effectiveAt,
    occurredAt: now,
    source: { id: row.id, name: row.name, url: finding.sourceUrl, routing: row.routing },
    details: {
      type: finding.type,
      monitor: { id: row.id, name: row.name, url: row.url, brand: row.brand, official: row.official, region: row.region, language: row.language },
      detectedAt: now.toISOString(),
      evidence: finding.evidence,
    },
  };
}

function healthAlert(row: MonitorRow, fingerprint: string, title: string, body: string, severity: 'low' | 'normal'): AdminAlert {
  const thread = `monitor:${row.id}:health`;
  return {
    key: `${thread}:${fingerprint}:${Date.now()}`,
    kind: 'system', category: 'system', severity, title, body, thread, fingerprint,
    verification: 'verified',
    source: { id: row.id, name: row.name, url: row.url, routing: null },
    details: { monitor: { id: row.id, name: row.name, url: row.url } },
  };
}

function scanSummary(snapshot: Snapshot): string {
  if (snapshot.kind === 'feed') {
    return `${snapshot.items.length} existing post${snapshot.items.length === 1 ? '' : 's'} noted as the baseline. New posts will alert.`;
  }
  const preorder = snapshot.ctas.filter((c) => c.kind === 'preorder' || c.kind === 'reserve').length;
  return [
    `${Object.keys(snapshot.products).length} products`,
    `${snapshot.prices.length} prices`,
    `${preorder} preorder button${preorder === 1 ? '' : 's'}`,
    `${snapshot.dates.length} dated mention${snapshot.dates.length === 1 ? '' : 's'}`,
    `${snapshot.promos.length} offer line${snapshot.promos.length === 1 ? '' : 's'}`,
  ].join(', ') + `. Section watched: ${snapshot.section}${snapshot.section === 'selector' ? '' : ' content'}; availability: ${snapshot.availability.replace('_', ' ')}.`;
}

async function recordCheck(row: MonitorRow, outcome: string, fetched: FetchResult | null, findings: Finding[], error: string | null, hash: string | null) {
  await pool.query(`INSERT INTO site_monitor_checks (monitor_id, outcome, http_status, duration_ms, bytes, content_hash, findings, error)
    VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)`,
  [row.id, outcome, fetched?.status || null, fetched?.durationMs ?? null, fetched?.bytes ?? null, hash,
    JSON.stringify(findings.map((f) => ({ type: f.type, severity: f.severity, title: f.title }))), error]);
  await pool.query(`DELETE FROM site_monitor_checks WHERE monitor_id = $1 AND id NOT IN (
    SELECT id FROM site_monitor_checks WHERE monitor_id = $1 ORDER BY checked_at DESC LIMIT $2)`, [row.id, KEEP_CHECKS]);
}

/** Feed items not seen before, recorded as seen. */
async function freshFeedItems(row: MonitorRow, snapshot: FeedSnapshot) {
  const fresh = [];
  for (const item of snapshot.items) {
    const inserted = await pool.query(`INSERT INTO site_monitor_items (monitor_id, item_key, title, link, published_at)
      VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING RETURNING item_key`,
    [row.id, item.key, item.title, item.link, item.publishedAt]);
    if (inserted.rows.length) fresh.push(item);
  }
  if (fresh.length) {
    await pool.query(`DELETE FROM site_monitor_items WHERE monitor_id = $1 AND item_key NOT IN (
      SELECT item_key FROM site_monitor_items WHERE monitor_id = $1 ORDER BY first_seen_at DESC LIMIT $2)`, [row.id, KEEP_FEED_ITEMS]);
  }
  return fresh;
}

/** One check of one monitor. The caller holds its lock. */
async function check(row: MonitorRow, settings: NotificationSettings, now: Date, deadline: number): Promise<CheckSummary> {
  const timeoutMs = Math.max(3000, Math.min(12_000, deadline - Date.now() - 2000));
  const fetched = await politeFetch({
    url: row.url, etag: row.baseline ? row.etag : null, lastModified: row.baseline ? row.last_modified : null,
    language: row.language, timeoutMs,
  });
  const windows = await activeWindows(now, BOOST_LEAD_MINUTES + MAX_INTERVAL_MINUTES);

  if (fetched.outcome !== 'ok' && fetched.outcome !== 'not_modified') {
    const failures = row.consecutive_failures + 1;
    const error = fetched.error ?? `HTTP ${fetched.status}`;
    await pool.query(`UPDATE site_monitors SET last_checked_at = NOW(), last_status = $2, last_outcome = $3, last_error = $4,
        consecutive_failures = $5, check_count = check_count + 1, next_check_at = $6, lock_until = NULL WHERE id = $1`,
    [row.id, fetched.status || null, fetched.outcome, error, failures,
      nextCheckAt(row, { ok: false, failures, unchanged: row.unchanged_checks, retryAfterSeconds: fetched.retryAfterSeconds }, windows, now)]);
    await recordCheck(row, fetched.outcome, fetched, [], error, null);
    if (fetched.outcome === 'blocked' || failures === FAILURES_BEFORE_ALERT) {
      await notifyAdmin(healthAlert(row, `failing:${fetched.outcome}`, `Monitor ${fetched.outcome === 'blocked' ? 'blocked' : 'failing'}: ${row.name}`,
        `${error}\n${failures} failed check${failures === 1 ? '' : 's'} in a row. MatBoss keeps trying, less often.`, 'normal'), now);
    }
    return { id: row.id, name: row.name, outcome: fetched.outcome, findings: 0, error };
  }

  const recovered = row.consecutive_failures >= FAILURES_BEFORE_ALERT;
  if (recovered) {
    await notifyAdmin(healthAlert(row, 'ok', `Monitor working again: ${row.name}`, 'The last check succeeded.', 'low'), now);
  }

  if (fetched.outcome === 'not_modified' && row.baseline) {
    const unchanged = row.unchanged_checks + 1;
    await pool.query(`UPDATE site_monitors SET last_checked_at = NOW(), last_success_at = NOW(), last_status = 304,
        last_outcome = 'not_modified', last_error = NULL, consecutive_failures = 0, unchanged_checks = $2,
        check_count = check_count + 1, next_check_at = $3, lock_until = NULL WHERE id = $1`,
    [row.id, unchanged, nextCheckAt(row, { ok: true, failures: 0, unchanged, retryAfterSeconds: null }, windows, now)]);
    await recordCheck(row, 'not_modified', fetched, [], null, row.content_hash);
    return { id: row.id, name: row.name, outcome: 'not_modified', findings: 0, error: null };
  }

  const snapshot = extract(fetched.body, fetched.contentType, {
    url: fetched.finalUrl || row.url, selector: row.selector, mode: row.mode as 'auto' | 'full' | 'section',
    brand: row.brand, timeZone: row.time_zone ?? settings.timeZone, ignorePatterns: row.options?.ignorePatterns,
    trackLinks: row.options?.trackLinks, now,
  });
  const hash = snapshot.kind === 'page' ? snapshot.textHash : digest(snapshot.items.map((item) => item.key));
  const ctx = contextFor({ ...row, final_url: fetched.finalUrl }, settings);
  let findings: Finding[] = [];
  let outcome: string;
  let seen = row.baseline?.seen ?? emptySeen();
  const previous = row.baseline?.snapshot;

  if (!previous || previous.kind !== snapshot.kind) {
    outcome = 'baseline';
    if (snapshot.kind === 'feed') await freshFeedItems(row, snapshot);
    await notifyAdmin({
      key: `monitor:${row.id}:baseline:${now.getTime()}`,
      kind: 'monitor', category: 'website_change', severity: 'low',
      title: `Monitoring started: ${row.name}`,
      body: scanSummary(snapshot),
      verification: row.official ? 'detected' : 'unverified',
      source: { id: row.id, name: row.name, url: row.url, routing: { severity: null, push: 'never', quietBypass: false, maxPerHour: null, cooldownMinutes: null } },
      details: { type: 'baseline', monitor: { id: row.id, name: row.name, url: row.url } },
    }, now);
  } else if (snapshot.kind === 'feed') {
    findings = diffFeed(snapshot, await freshFeedItems(row, snapshot), ctx, now);
    outcome = findings.length ? 'changed' : 'unchanged';
  } else {
    findings = diffPage(previous as PageSnapshot, snapshot, seen, ctx);
    if (snapshot.selectorMatched === false && (previous as PageSnapshot).selectorMatched !== false) {
      await notifyAdmin(healthAlert(row, 'selector-missing', `Section not found: ${row.name}`,
        `The page no longer has an element matching “${row.selector}”. Update the monitor's section, or watch the whole page.`, 'normal'), now);
    }
    outcome = findings.length ? 'changed' : snapshot.textHash === (previous as PageSnapshot).textHash ? 'unchanged' : 'minor_change';
  }
  if (snapshot.kind === 'page') seen = remember(seen, snapshot);

  for (const finding of findings) {
    await notifyAdmin(alertFor(finding, row, now), now);
    if (finding.window) {
      await suggestWindow({
        brand: row.brand, region: row.region, title: finding.window.title,
        startsAt: finding.window.at ? new Date(finding.window.at) : new Date(finding.effectiveAt ?? now),
        timeKnown: Boolean(finding.window.at), sourceUrl: finding.sourceUrl, monitorId: row.id, evidence: finding.window.text,
        dedupeKey: `${row.brand}:${row.region ?? 'global'}:${finding.window.kind}:${finding.window.date}T${finding.window.time ?? ''}`,
      });
    }
  }

  const unchanged = outcome === 'unchanged' || outcome === 'minor_change' ? row.unchanged_checks + 1 : 0;
  await pool.query(`UPDATE site_monitors SET baseline = $2::jsonb, baseline_at = COALESCE(CASE WHEN $3 THEN NOW() END, baseline_at),
      etag = $4, last_modified = $5, content_hash = $6, final_url = $7, last_checked_at = NOW(), last_success_at = NOW(),
      last_changed_at = CASE WHEN $8 THEN NOW() ELSE last_changed_at END, last_status = $9, last_outcome = $10, last_error = NULL,
      consecutive_failures = 0, unchanged_checks = $11, check_count = check_count + 1,
      kind = CASE WHEN kind = 'auto' THEN $12 ELSE kind END, next_check_at = $13, lock_until = NULL
    WHERE id = $1`,
  [row.id, JSON.stringify({ snapshot, seen: snapshot.kind === 'page' ? seen : null }), outcome === 'baseline',
    fetched.etag, fetched.lastModified, hash, fetched.finalUrl, findings.length > 0, fetched.status, outcome, unchanged,
    snapshot.kind, nextCheckAt(row, { ok: true, failures: 0, unchanged, retryAfterSeconds: null }, windows, now)]);
  await recordCheck(row, outcome, fetched, findings, fetched.truncated ? 'Page larger than 3 MB; only the start was read.' : null, hash);
  return { id: row.id, name: row.name, outcome, findings: findings.length, error: null };
}

async function claim(id: string): Promise<MonitorRow | null> {
  return (await pool.query<MonitorRow>(`UPDATE site_monitors SET lock_until = NOW() + INTERVAL '2 minutes'
    WHERE id = $1 AND (lock_until IS NULL OR lock_until < NOW()) RETURNING *`, [id])).rows[0] ?? null;
}

/** Checks one monitor now ("Check now" in the admin), whatever its schedule. */
export async function checkMonitorNow(id: string, settings: NotificationSettings, now = new Date()): Promise<CheckSummary | null> {
  await ensureMonitorTables();
  const row = await claim(id);
  if (!row) return null;
  try {
    // Admin requests have to answer within the 10-second function limit.
    return await check(row, settings, now, Date.now() + 8_500);
  } catch (error) {
    await pool.query('UPDATE site_monitors SET lock_until = NULL, last_error = $2 WHERE id = $1',
      [id, error instanceof Error ? error.message : String(error)]);
    throw error;
  }
}

/** Every monitor due by `now`, within the time budget. */
export async function runDueMonitors(settings: NotificationSettings, now: Date, deadline: number) {
  await ensureMonitorTables();
  const due = (await pool.query<{ id: string; url: string }>(`SELECT id, url FROM site_monitors
    WHERE enabled AND next_check_at <= $1 AND (lock_until IS NULL OR lock_until < $1)
    ORDER BY next_check_at LIMIT 15`, [now])).rows;
  const bySite = new Map<string, string[]>();
  for (const { id, url } of due) bySite.set(host(url), [...(bySite.get(host(url)) ?? []), id]);
  const results: CheckSummary[] = [];
  const sites = [...bySite.values()];
  const worker = async () => {
    for (let ids = sites.shift(); ids; ids = sites.shift()) {
      for (const [index, id] of ids.entries()) {
        if (deadline - Date.now() < 8000) return;
        if (index > 0) await sleep(SITE_PAUSE_MS);
        const row = await claim(id);
        if (!row) continue;
        try {
          results.push(await check(row, settings, now, deadline));
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          console.error('Monitor check failed', row.name, message);
          await pool.query(`UPDATE site_monitors SET lock_until = NULL, last_error = $2, consecutive_failures = consecutive_failures + 1,
            next_check_at = NOW() + make_interval(mins => GREATEST(interval_minutes, 15)) WHERE id = $1`, [id, message]);
          results.push({ id, name: row.name, outcome: 'error', findings: 0, error: message });
        }
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(PARALLEL_SITES, sites.length) }, worker));
  return {
    checked: results.length,
    changed: results.filter((r) => r.outcome === 'changed').length,
    findings: results.reduce((sum, r) => sum + r.findings, 0),
    failed: results.filter((r) => r.error).length,
    remaining: due.length - results.length,
  };
}

export async function nextMonitorCheckAt(): Promise<Date | null> {
  await ensureMonitorTables();
  const row = (await pool.query<{ at: Date | null }>('SELECT MIN(next_check_at) AS at FROM site_monitors WHERE enabled')).rows[0];
  return row?.at ? new Date(row.at) : null;
}

/** Adds the starter sources for a region; existing ones are left alone. Returns how many were added. */
export async function addRegionPresets(region: ShoppingRegion): Promise<number> {
  let added = 0;
  for (const preset of regionPresets(region)) {
    const { preset: id, ...input } = preset;
    if (await createMonitor(input as MonitorInput, id)) added++;
  }
  return added;
}

/**
 * The first time the engine runs, the official Apple and Samsung sources for
 * the admin's shopping region are added. Deleting them later is respected.
 */
export async function seedDefaultMonitors(settings: NotificationSettings): Promise<number> {
  await Promise.all([ensureMonitorTables(), ensureAdminAlertTables()]);
  const seeded = (await pool.query(`SELECT 1 FROM notification_jobs WHERE name = 'monitor-presets'`)).rows.length > 0;
  if (seeded) return 0;
  await jobStarted('monitor-presets');
  const added = await addRegionPresets(settings.shoppingRegion as ShoppingRegion);
  await jobFinished('monitor-presets', { region: settings.shoppingRegion, added });
  return added;
}

/** A dry run for the monitor form: fetch and extract without saving anything. */
export async function testMonitor(input: MonitorInput, settings: NotificationSettings) {
  const fetched = await politeFetch({ url: input.url, language: input.language, timeoutMs: 7_000 });
  if (fetched.outcome !== 'ok') {
    return { outcome: fetched.outcome, status: fetched.status, error: fetched.error, durationMs: fetched.durationMs };
  }
  const snapshot = extract(fetched.body, fetched.contentType, {
    url: fetched.finalUrl || input.url, selector: input.selector, mode: input.mode, brand: input.brand,
    timeZone: input.timeZone ?? settings.timeZone, ignorePatterns: input.options.ignorePatterns, trackLinks: input.options.trackLinks,
  });
  const base = { outcome: 'ok', status: fetched.status, finalUrl: fetched.finalUrl, contentType: fetched.contentType,
    bytes: fetched.bytes, truncated: fetched.truncated, durationMs: fetched.durationMs, kind: snapshot.kind };
  if (snapshot.kind === 'feed') return { ...base, title: snapshot.title, items: snapshot.items.slice(0, 8) };
  return {
    ...base,
    title: snapshot.title,
    section: snapshot.section,
    selectorMatched: snapshot.selectorMatched,
    lineCount: snapshot.lines.length,
    textLength: snapshot.textLength,
    sampleLines: snapshot.lines.slice(0, 12),
    availability: snapshot.availability,
    products: Object.values(snapshot.products).slice(0, 12),
    ctas: [...snapshot.ctas.filter((c) => c.kind !== 'buy'), ...snapshot.ctas.filter((c) => c.kind === 'buy')].slice(0, 12),
    prices: snapshot.prices.slice(0, 12).map((price) => ({ price, context: snapshot.priceContext[price] })),
    dates: snapshot.dates.slice(0, 8),
    promos: snapshot.promos.slice(0, 8),
    links: Object.entries(snapshot.links).slice(0, 12).map(([path, label]) => ({ path, label })),
  };
}
