import db from '../db';
import { randomUUID } from 'crypto';
import type { BookingActivityFeed, Discipline, ProofEvent } from '../../../src/lib/bookingProof';

// Durable reservations are separate from the legacy integer availability IDs.
// Each occupied minute has a unique key, preventing overlaps even after schedule edits.
// Each reservation also keeps an anonymous profile (style, approximate place, size)
// that the calendar's social proof is built from; names and contacts never leave here.
let tables: Promise<void> | undefined;
export function ensureBookingTables(): Promise<void> {
  if (!tables) tables = createTables().catch((error) => { tables = undefined; throw error; });
  return tables;
}

async function createTables(): Promise<void> {
  await db.query(`CREATE TABLE IF NOT EXISTS call_reservations (
    request_id UUID PRIMARY KEY, booking_id TEXT UNIQUE NOT NULL,
    starts_at TIMESTAMPTZ NOT NULL, ends_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), email TEXT NOT NULL,
    school_name TEXT NOT NULL, owner_name TEXT NOT NULL,
    confirmation JSONB NOT NULL
  )`);
  await db.query(`ALTER TABLE call_reservations
    ADD COLUMN IF NOT EXISTS discipline TEXT, ADD COLUMN IF NOT EXISTS city TEXT,
    ADD COLUMN IF NOT EXISTS region TEXT, ADD COLUMN IF NOT EXISTS country TEXT,
    ADD COLUMN IF NOT EXISTS students INTEGER`);
  await db.query(`CREATE TABLE IF NOT EXISTS call_reserved_minutes (
    minute_at TIMESTAMPTZ PRIMARY KEY,
    request_id UUID NOT NULL REFERENCES call_reservations(request_id)
  )`);
}

export interface BookerProfile {
  discipline: Discipline | null;
  city: string | null;
  region: string | null;
  country: string | null;
  students: number | null;
}

export async function existingReservation(requestId: string, email: string) {
  await ensureBookingTables();
  const result = await db.query('SELECT confirmation, email FROM call_reservations WHERE request_id = $1', [requestId]);
  const row = result.rows[0];
  if (!row) return null;
  if (row.email !== email.trim().toLowerCase()) throw new Error('Request already used');
  return row.confirmation;
}

export async function reserveCall(input: {
  requestId: string; start: Date; duration: number; email: string; school: string; owner: string;
  slot: { slot_date: string; start_time: string; end_time: string };
  profile?: BookerProfile;
}) {
  await ensureBookingTables();
  const confirmation = {
    // Keep the legacy automation/database limit of 20 characters.
    booking_id: `MAT-${input.slot.slot_date.replace(/-/g, '')}-${randomUUID().slice(0, 7).toUpperCase()}`,
    slot_date: input.slot.slot_date, start_time: input.slot.start_time, end_time: input.slot.end_time,
    owner_name: input.owner, school_name: input.school, email: input.email,
  };
  const profile = input.profile;
  // One statement is atomic: any occupied minute rolls back the reservation too.
  try {
    await db.query(`WITH reservation AS (
      INSERT INTO call_reservations (request_id, booking_id, starts_at, ends_at, email, school_name, owner_name, confirmation,
        discipline, city, region, country, students)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, $11, $12, $13) RETURNING request_id, starts_at, ends_at
    ) INSERT INTO call_reserved_minutes (minute_at, request_id)
      SELECT minute_at, request_id FROM reservation,
      LATERAL generate_series(starts_at, ends_at - interval '1 minute', interval '1 minute') AS minute_at`,
    [input.requestId, confirmation.booking_id, input.start.toISOString(),
      new Date(input.start.getTime() + input.duration * 60000).toISOString(),
      input.email.trim().toLowerCase(), input.school, input.owner, JSON.stringify(confirmation),
      profile?.discipline ?? null, profile?.city ?? null, profile?.region ?? null, profile?.country ?? null, profile?.students ?? null]);
    return { confirmation, conflict: false };
  } catch (error) {
    if ((error as { code?: string }).code !== '23505') throw error;
    const prior = await existingReservation(input.requestId, input.email);
    return { confirmation: prior, conflict: !prior };
  }
}

export interface ReservedCall {
  starts_at: Date; ends_at: Date; created_at: Date;
  discipline: Discipline | null; city: string | null; region: string | null; country: string | null;
}

export async function reservedCalls(from: Date, to: Date): Promise<ReservedCall[]> {
  await ensureBookingTables();
  return (await db.query(`SELECT starts_at, ends_at, created_at, discipline, city, region, country FROM call_reservations
    WHERE starts_at < $2 AND ends_at > $1 ORDER BY starts_at`, [from.toISOString(), to.toISOString()])).rows;
}

const tally = (rows: Array<{ key: string | null; n: number }>) =>
  Object.fromEntries(rows.filter((row) => row.key).map((row) => [row.key as string, Number(row.n)]));

/** Anonymous activity from confirmed reservations only: styles, approximate places, counts and times. */
export async function bookingActivity(): Promise<BookingActivityFeed> {
  await ensureBookingTables();
  const school = 'lower(trim(school_name))';
  const [summary, recent, upcoming, week, regions, live] = await Promise.all([
    db.query(`SELECT
      COUNT(DISTINCT ${school}) FILTER (WHERE created_at >= NOW() - interval '7 days')::int AS schools_last_week,
      COUNT(*) FILTER (WHERE starts_at > NOW() AND starts_at <= NOW() + interval '12 hours')::int AS calls_next_12_hours,
      MAX(created_at) FILTER (WHERE created_at >= NOW() - interval '24 hours') AS latest_booking_at
      FROM call_reservations`),
    db.query(`SELECT discipline, city, region, country, students, created_at FROM call_reservations
      WHERE created_at >= NOW() - interval '14 days' ORDER BY created_at DESC LIMIT 8`),
    db.query(`SELECT COALESCE(discipline, 'unknown') AS key, COUNT(*)::int AS n FROM call_reservations
      WHERE starts_at > NOW() AND starts_at <= NOW() + interval '12 hours' GROUP BY 1`),
    db.query(`SELECT COALESCE(discipline, 'unknown') AS key, COUNT(DISTINCT ${school})::int AS n FROM call_reservations
      WHERE created_at >= NOW() - interval '7 days' GROUP BY 1`),
    db.query(`SELECT country || '-' || region AS key, COUNT(DISTINCT ${school})::int AS n FROM call_reservations
      WHERE created_at >= NOW() - interval '7 days' AND country IS NOT NULL AND region IS NOT NULL GROUP BY 1`),
    db.query(`SELECT discipline, city, region, country FROM call_reservations
      WHERE starts_at <= NOW() AND ends_at > NOW() ORDER BY starts_at LIMIT 1`),
  ]);
  const row = summary.rows[0];
  return {
    schools_last_week: row.schools_last_week,
    calls_next_12_hours: row.calls_next_12_hours,
    latest_booking_at: row.latest_booking_at ? new Date(row.latest_booking_at).toISOString() : null,
    recent: recent.rows.map((event): ProofEvent => ({
      discipline: event.discipline, city: event.city, region: event.region, country: event.country,
      students: event.students, booked_at: new Date(event.created_at).toISOString(),
    })),
    upcoming_by_discipline: tally(upcoming.rows),
    week_by_discipline: tally(week.rows),
    week_by_region: tally(regions.rows),
    in_progress: live.rows[0] ?? null,
  };
}
