import pool from '../db';
import { HOLIDAY_LOOK_IDS, isHolidayLook, type HolidayLookId } from '../../../src/lib/holidayLooks';
import { hasDatabaseConfig } from './database';

// Which Christmas looks are on. All of them are on until the first save.

const CACHE_MS = 5_000;
let cached: { value: HolidayLookId[]; at: number } | null = null;

let tablePromise: Promise<void> | undefined;
function ensureTable(): Promise<void> {
  if (!tablePromise) tablePromise = pool.query(`CREATE TABLE IF NOT EXISTS holiday_looks (
      id SMALLINT PRIMARY KEY CHECK (id = 1),
      looks JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`).then(() => undefined, (error) => { tablePromise = undefined; throw error; });
  return tablePromise;
}

export async function loadHolidayLooks({ fresh = false } = {}): Promise<HolidayLookId[]> {
  if (!hasDatabaseConfig()) return HOLIDAY_LOOK_IDS;
  if (!fresh && cached && Date.now() - cached.at < CACHE_MS) return cached.value;
  await ensureTable();
  const row = (await pool.query('SELECT looks FROM holiday_looks WHERE id = 1')).rows[0];
  // Ids that no longer exist are skipped, so retiring a look never switches the others back on.
  const value = row ? (Array.isArray(row.looks) ? row.looks.filter(isHolidayLook) : []) : HOLIDAY_LOOK_IDS;
  cached = { value, at: Date.now() };
  return value;
}

export async function saveHolidayLooks(looks: HolidayLookId[]): Promise<HolidayLookId[]> {
  await ensureTable();
  await pool.query(`INSERT INTO holiday_looks (id, looks, updated_at) VALUES (1, $1, NOW())
    ON CONFLICT (id) DO UPDATE SET looks = EXCLUDED.looks, updated_at = NOW()`, [JSON.stringify(looks)]);
  cached = { value: looks, at: Date.now() };
  return looks;
}
