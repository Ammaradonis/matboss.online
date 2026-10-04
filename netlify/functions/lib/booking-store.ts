import db from '../db';
import { randomUUID } from 'crypto';

// Durable reservations are separate from the legacy integer availability IDs.
// Each occupied minute has a unique key, preventing overlaps even after schedule edits.
export async function ensureBookingTables(): Promise<void> {
  await db.query(`CREATE TABLE IF NOT EXISTS call_reservations (
    request_id UUID PRIMARY KEY, booking_id TEXT UNIQUE NOT NULL,
    starts_at TIMESTAMPTZ NOT NULL, ends_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), email TEXT NOT NULL,
    school_name TEXT NOT NULL, owner_name TEXT NOT NULL,
    confirmation JSONB NOT NULL
  )`);
  await db.query(`CREATE TABLE IF NOT EXISTS call_reserved_minutes (
    minute_at TIMESTAMPTZ PRIMARY KEY,
    request_id UUID NOT NULL REFERENCES call_reservations(request_id)
  )`);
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
}) {
  await ensureBookingTables();
  const confirmation = {
    // Keep the legacy automation/database limit of 20 characters.
    booking_id: `MAT-${input.slot.slot_date.replace(/-/g, '')}-${randomUUID().slice(0, 7).toUpperCase()}`,
    slot_date: input.slot.slot_date, start_time: input.slot.start_time, end_time: input.slot.end_time,
    owner_name: input.owner, school_name: input.school, email: input.email,
  };
  // One statement is atomic: any occupied minute rolls back the reservation too.
  try {
    await db.query(`WITH reservation AS (
      INSERT INTO call_reservations (request_id, booking_id, starts_at, ends_at, email, school_name, owner_name, confirmation)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb) RETURNING request_id, starts_at, ends_at
    ) INSERT INTO call_reserved_minutes (minute_at, request_id)
      SELECT minute_at, request_id FROM reservation,
      LATERAL generate_series(starts_at, ends_at - interval '1 minute', interval '1 minute') AS minute_at`,
    [input.requestId, confirmation.booking_id, input.start.toISOString(),
      new Date(input.start.getTime() + input.duration * 60000).toISOString(),
      input.email.trim().toLowerCase(), input.school, input.owner, JSON.stringify(confirmation)]);
    return { confirmation, conflict: false };
  } catch (error) {
    if ((error as { code?: string }).code !== '23505') throw error;
    const prior = await existingReservation(input.requestId, input.email);
    return { confirmation: prior, conflict: !prior };
  }
}

export async function reservedCalls(from: Date, to: Date): Promise<Array<{ starts_at: Date; ends_at: Date; created_at: Date }>> {
  await ensureBookingTables();
  return (await db.query(`SELECT starts_at, ends_at, created_at FROM call_reservations
    WHERE starts_at < $2 AND ends_at > $1 ORDER BY starts_at`, [from.toISOString(), to.toISOString()])).rows;
}

export async function bookingActivity() {
  await ensureBookingTables();
  const { rows } = await db.query(`SELECT
    COUNT(DISTINCT lower(trim(school_name))) FILTER (WHERE created_at >= NOW() - interval '7 days')::int AS schools_last_week,
    COUNT(*) FILTER (WHERE starts_at > NOW() AND starts_at <= NOW() + interval '12 hours')::int AS calls_next_12_hours,
    MAX(created_at) FILTER (WHERE created_at >= NOW() - interval '24 hours') AS latest_booking_at
    FROM call_reservations`);
  return rows[0];
}
