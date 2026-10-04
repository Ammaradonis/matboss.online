import pool from '../db';
import rawDefaults from '../../../availability-config.json';
import { parseAvailabilityConfig, type AvailabilityConfig } from '../../../src/lib/availability';
import { hasDatabaseConfig } from './database';

// The live booking schedule. It is saved from /admin/availability-config; until
// the first save (or without a database) the defaults in availability-config.json apply.

export interface StoredAvailability {
  config: AvailabilityConfig;
  saved: boolean;
  updatedAt: string | null;
}

const parsedDefaults = parseAvailabilityConfig(rawDefaults);
if (!parsedDefaults.ok) throw new Error(`availability-config.json is invalid: ${parsedDefaults.error}`);
export const DEFAULT_AVAILABILITY: AvailabilityConfig = parsedDefaults.config;

// Each function instance re-reads at most this often, so a save shows within seconds.
const CACHE_MS = 10_000;
let cached: { value: StoredAvailability; at: number } | null = null;

let tablePromise: Promise<void> | undefined;
function ensureTable(): Promise<void> {
  if (!tablePromise) tablePromise = pool.query(`CREATE TABLE IF NOT EXISTS availability_config (
      id SMALLINT PRIMARY KEY CHECK (id = 1),
      config JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`).then(() => undefined, (error) => { tablePromise = undefined; throw error; });
  return tablePromise;
}

function fromRow(row: { config: unknown; updated_at: Date | string } | undefined): StoredAvailability {
  if (!row) return { config: DEFAULT_AVAILABILITY, saved: false, updatedAt: null };
  const parsed = parseAvailabilityConfig(row.config);
  if (!parsed.ok) {
    console.error('Saved availability is invalid; using defaults:', parsed.error);
    return { config: DEFAULT_AVAILABILITY, saved: false, updatedAt: null };
  }
  return { config: parsed.config, saved: true, updatedAt: new Date(row.updated_at).toISOString() };
}

/** The schedule to serve. A brief database outage falls back to the last schedule this instance read. */
export async function loadAvailability(): Promise<StoredAvailability> {
  if (!hasDatabaseConfig()) return fromRow(undefined);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.value;
  try {
    await ensureTable();
    const row = (await pool.query('SELECT config, updated_at FROM availability_config WHERE id = 1')).rows[0];
    cached = { value: fromRow(row), at: Date.now() };
    return cached.value;
  } catch (error) {
    if (cached) return cached.value;
    throw error;
  }
}

export async function saveAvailability(config: AvailabilityConfig): Promise<StoredAvailability> {
  await ensureTable();
  const row = (await pool.query(`INSERT INTO availability_config (id, config, updated_at) VALUES (1, $1, NOW())
    ON CONFLICT (id) DO UPDATE SET config = EXCLUDED.config, updated_at = NOW()
    RETURNING config, updated_at`, [JSON.stringify(config)])).rows[0];
  cached = { value: fromRow(row), at: Date.now() };
  return cached.value;
}
