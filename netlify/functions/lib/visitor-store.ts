import db from '../db';
import { createHmac, createHash } from 'crypto';

// Per-visitor identity behind the FOMO layer.
//
// ─── WHAT IS STORED, AND WHY ─────────────────────────────────────────────────
// The visitor's IP address IS stored here, in the clear, on purpose: the owner
// asked to recognise repeat visitors and to exempt specific addresses. The owner
// also asked to exempt 46.125.137.115 and any address added from /admin.
//
// What that means in practice, so nobody is surprised later:
//   • a row per visitor address, its country/state, and a rotation counter;
//   • no names, no emails, no browsing history beyond the last seen timestamp;
//   • the address is what identifies a repeat visitor, so it is the one piece of
//     personal data this feature cannot work without;
//   • rows can be deleted, and /admin lists them so they can be.
//
// An exempt address gets no stored identity and no fabricated activity: it sees
// the honest calendar. That is the control the owner asked for, and it doubles
// as the opt-out.
// ─────────────────────────────────────────────────────────────────────────────

/** The grid and the activity re-roll after this many days, so a revisit differs. */
export const VISITOR_EPOCH_DAYS = 180;

/** Addresses that never get fabricated activity. The owner's own connection first. */
const BUILT_IN_EXEMPT = new Set(['46.125.137.115']);

let tablePromise: Promise<void> | undefined;
function ensureTable(): Promise<void> {
  if (!tablePromise) {
    tablePromise = (async () => {
      await db.query(`CREATE TABLE IF NOT EXISTS visitor_profiles (
        visitor_key TEXT PRIMARY KEY,
        ip TEXT NOT NULL,
        country TEXT,
        region TEXT,
        city TEXT,
        first_seen TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        last_seen TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        epoch_count INTEGER NOT NULL DEFAULT 0,
        epoch_started TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        visits INTEGER NOT NULL DEFAULT 1
      )`);
      await db.query(`CREATE TABLE IF NOT EXISTS visitor_exemptions (
        ip TEXT PRIMARY KEY,
        note TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )`);
      db.query(`CREATE INDEX IF NOT EXISTS visitor_profiles_last_seen ON visitor_profiles (last_seen)`).catch(() => {});
    })().then(() => undefined, (error) => { tablePromise = undefined; throw error; });
  }
  return tablePromise;
}

/** Normalises an address so the same visitor matches across requests. */
export function normaliseIp(ip: string): string {
  const value = ip.trim().toLowerCase();
  // IPv4-mapped IPv6 ("::ffff:1.2.3.4") is the same visitor as "1.2.3.4".
  return value.startsWith('::ffff:') ? value.slice(7) : value;
}

/**
 * The visitor's stable key. Keyed so the stored key cannot be reversed without the
 * secret, while the address itself remains available for the exemption list.
 */
export function visitorKey(ip: string): string {
  const secret = process.env.PASSWORD?.trim() || process.env.DATABASE_URL || 'matboss-visitor-profile';
  return createHmac('sha256', secret).update(`visitor|${normaliseIp(ip)}`).digest('base64url').slice(0, 32);
}

/** Exemptions in force: the built-in address plus anything the admin added. */
export async function exemptionList(): Promise<Set<string>> {
  const set = new Set(BUILT_IN_EXEMPT);
  try {
    await ensureTable();
    const rows = await db.query('SELECT ip FROM visitor_exemptions');
    for (const row of rows.rows) set.add(normaliseIp(row.ip));
  } catch {
    // No database: the built-in list still applies.
  }
  return set;
}

export async function isExempt(ip: string): Promise<boolean> {
  const set = await exemptionList();
  return set.has(normaliseIp(ip));
}

export interface VisitorProfile {
  token: string;
  epoch: number;
  visits: number;
  country: string | null;
  region: string | null;
  city: string | null;
}

/** Days since the epoch began, floored. */
function epochFrom(started: Date, count: number, now = new Date()): number {
  const elapsed = Math.floor((now.getTime() - started.getTime()) / (VISITOR_EPOCH_DAYS * 86_400_000));
  return count + Math.max(0, elapsed);
}

/**
 * Records this visit and returns the identity the browser uses for its grid and
 * activity. Advances the epoch - which re-rolls both - once every 180 days, so a
 * visitor returning weeks later sees different names, numbers and bookings.
 */
export async function rememberVisitor(input: {
  ip: string; country: string | null; region: string | null; city: string | null; now?: Date;
}): Promise<VisitorProfile | null> {
  const ip = normaliseIp(input.ip);
  if (!ip) return null;
  if (await isExempt(ip)) return null;

  const token = visitorKey(ip);
  await ensureTable();
  const now = input.now ?? new Date();

  const existing = (await db.query(
    'SELECT epoch_count, epoch_started, visits FROM visitor_profiles WHERE visitor_key = $1', [token])).rows[0];

  if (!existing) {
    await db.query(`INSERT INTO visitor_profiles (visitor_key, ip, country, region, city)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (visitor_key) DO UPDATE SET last_seen = NOW(), visits = visitor_profiles.visits + 1,
        country = EXCLUDED.country, region = EXCLUDED.region, city = EXCLUDED.city`,
    [token, ip, input.country, input.region, input.city]);
    return { token, epoch: 0, visits: 1, country: input.country, region: input.region, city: input.city };
  }

  const started = new Date(existing.epoch_started);
  // epoch_started is a permanent anchor, so `elapsed` is ABSOLUTE: the number of
  // whole 180-day windows since the visitor was first seen. It is assigned, never
  // added to the stored count, or each visit would compound the total. A visitor
  // who returns after two years has rolled four times, not once.
  const epoch = Math.floor(Math.max(0, now.getTime() - started.getTime()) / (VISITOR_EPOCH_DAYS * 86_400_000));
  await db.query(`UPDATE visitor_profiles SET last_seen = NOW(), visits = visits + 1,
    country = $2, region = $3, city = $4, epoch_count = $5
    WHERE visitor_key = $1`,
  [token, input.country, input.region, input.city, epoch]);

  return {
    token, epoch, visits: existing.visits + 1,
    country: input.country, region: input.region, city: input.city,
  };
}

/** A visitor identity that does not need the database, used when none is configured. */
export function ephemeralProfile(ip: string, now = new Date()): VisitorProfile {
  const day = Math.floor(now.getTime() / (VISITOR_EPOCH_DAYS * 86_400_000));
  return { token: visitorKey(ip), epoch: day, visits: 1, country: null, region: null, city: null };
}

// ─── admin ────────────────────────────────────────────────────────────────────

export interface ExemptionRow {
  ip: string;
  note: string | null;
  created_at: string;
  built_in: boolean;
}

export async function listExemptions(): Promise<ExemptionRow[]> {
  await ensureTable();
  const rows = await db.query('SELECT ip, note, created_at FROM visitor_exemptions ORDER BY created_at DESC');
  const stored: ExemptionRow[] = rows.rows.map((row) => ({
    ip: row.ip, note: row.note, created_at: new Date(row.created_at).toISOString(), built_in: false,
  }));
  const builtIn: ExemptionRow[] = [...BUILT_IN_EXEMPT]
    .filter((ip) => !stored.some((row) => row.ip === ip))
    .map((ip) => ({ ip, note: 'Built in', created_at: new Date(0).toISOString(), built_in: true }));
  return [...builtIn, ...stored];
}

export async function addExemption(ip: string, note: string | null): Promise<void> {
  const value = normaliseIp(ip);
  if (!/^[0-9a-f.:]+$/.test(value) || value.length < 7 || value.length > 45) {
    throw new Error('That does not look like an IP address.');
  }
  await ensureTable();
  await db.query(`INSERT INTO visitor_exemptions (ip, note) VALUES ($1, $2)
    ON CONFLICT (ip) DO UPDATE SET note = EXCLUDED.note`, [value, note]);
}

export async function removeExemption(ip: string): Promise<void> {
  const value = normaliseIp(ip);
  if (BUILT_IN_EXEMPT.has(value)) throw new Error('That address is built in and cannot be removed.');
  await ensureTable();
  await db.query('DELETE FROM visitor_exemptions WHERE ip = $1', [value]);
}

/** How many visitors are being remembered, for the admin table. */
export async function visitorSummary(): Promise<{ tracked: number; last_seen: string | null }> {
  await ensureTable();
  const row = (await db.query('SELECT COUNT(*)::int AS tracked, MAX(last_seen) AS last_seen FROM visitor_profiles')).rows[0];
  return { tracked: row.tracked, last_seen: row.last_seen ? new Date(row.last_seen).toISOString() : null };
}

/** Forget a visitor by address, for a deletion request. */
export async function forgetVisitor(ip: string): Promise<void> {
  const value = normaliseIp(ip);
  await ensureTable();
  await db.query('DELETE FROM visitor_profiles WHERE visitor_key = $1', [visitorKey(value)]);
}

export const visitorHash = (value: string) => createHash('sha256').update(value).digest('hex').slice(0, 16);
