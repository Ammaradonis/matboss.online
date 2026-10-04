import db from '../db';
import { createHmac } from 'crypto';
import type { PresenceSnapshot } from '../../../src/lib/bookingProof';

// Who has the booking calendar open right now, for "N others are looking" proof.
// One row per network: a keyed hash of the IP that rotates daily, so nobody is
// tracked across days and several tabs on one connection count once. Only the
// state/nation and the slot ids on screen are kept, and only for ten minutes.

const ACTIVE = "interval '70 seconds'";

let table: Promise<void> | undefined;
function ensurePresenceTable(): Promise<void> {
  if (!table) table = db.query(`CREATE TABLE IF NOT EXISTS calendar_presence (
      visitor_key TEXT PRIMARY KEY, country TEXT, region TEXT,
      visible_slots BIGINT[] NOT NULL DEFAULT '{}', form_slot BIGINT,
      last_seen TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`).then(() => undefined, (error) => { table = undefined; throw error; });
  return table;
}

export function presenceKey(ip: string, now = new Date()): string {
  const secret = process.env.PASSWORD?.trim() || process.env.DATABASE_URL || 'matboss-calendar-presence';
  return createHmac('sha256', secret).update(`presence|${now.toISOString().slice(0, 10)}|${ip}`).digest('base64url').slice(0, 32);
}

export async function recordPresence(input: {
  key: string; country: string | null; region: string | null; visible: number[]; formSlot: number | null;
}): Promise<void> {
  await ensurePresenceTable();
  await db.query("DELETE FROM calendar_presence WHERE last_seen < NOW() - interval '10 minutes'");
  await db.query(`INSERT INTO calendar_presence (visitor_key, country, region, visible_slots, form_slot, last_seen)
    VALUES ($1, $2, $3, $4::bigint[], $5, NOW())
    ON CONFLICT (visitor_key) DO UPDATE SET country = EXCLUDED.country, region = EXCLUDED.region,
      visible_slots = EXCLUDED.visible_slots, form_slot = EXCLUDED.form_slot, last_seen = NOW()`,
  [input.key, input.country, input.region, input.visible, input.formSlot]);
}

export async function removePresence(key: string): Promise<void> {
  await ensurePresenceTable();
  await db.query('DELETE FROM calendar_presence WHERE visitor_key = $1', [key]);
}

/** Everyone else active in the last ~minute, and their interest in the slots this visitor can see. */
export async function presenceSnapshot(key: string, place: { country: string | null; region: string | null }, slots: number[]): Promise<PresenceSnapshot> {
  await ensurePresenceTable();
  const others = `visitor_key <> $1 AND last_seen > NOW() - ${ACTIVE}`;
  const [counts, viewing, forms] = await Promise.all([
    db.query(`SELECT COUNT(*)::int AS viewers,
      COUNT(*) FILTER (WHERE country = $2 AND region = $3)::int AS same_region
      FROM calendar_presence WHERE ${others}`, [key, place.country, place.region]),
    db.query(`SELECT id::text AS id, COUNT(*)::int AS n FROM calendar_presence, unnest(visible_slots) AS id
      WHERE ${others} AND id = ANY($2::bigint[]) GROUP BY id`, [key, slots]),
    db.query(`SELECT DISTINCT form_slot::text AS id FROM calendar_presence
      WHERE ${others} AND form_slot = ANY($2::bigint[])`, [key, slots]),
  ]);
  return {
    viewers: counts.rows[0].viewers,
    same_region: place.region ? counts.rows[0].same_region : 0,
    slot_viewers: Object.fromEntries(viewing.rows.map((row) => [row.id, row.n])),
    slot_in_form: forms.rows.map((row) => Number(row.id)),
  };
}
