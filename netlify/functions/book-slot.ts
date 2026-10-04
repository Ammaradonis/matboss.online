import type { Context } from '@netlify/functions';
import { randomUUID } from 'crypto';
import { isWithinPolicy, slotPolicyError } from '../../src/lib/availability';
import { findSlotById, slotInstantFromId, wireZone } from './slotGenerator';
import { bookingAlert, notifyAdmin } from './lib/admin-alerts';
import { DEFAULT_AVAILABILITY, loadAvailability } from './lib/availability-store';
import { existingReservation, reserveCall } from './lib/booking-store';

const PHONE_PATTERN = /^\d{10}$/;
const REQUEST_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const headers = { 'Content-Type': 'application/json' };
const json = (status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), { status, headers });

// Books a slot from the saved schedule and alerts the admin's phone.
//
// `request_id` is generated once per booking in the browser, so retries of the
// same booking alert once. `recovered: true` is the browser re-sending a booking
// the visitor already saw confirmed, because the first attempt never reached
// the server or its alert did not go out; it is only alerted, not re-validated.
// `alerted: false` in a response tells the browser to keep re-sending.
export default async (req: Request, _context: Context) => {
  if (req.method !== 'POST') return json(405, { error: 'Method not allowed' });

  try {
    const body = await req.json();
    const {
      slot_id,
      school_name,
      owner_name,
      email,
      phone,
      num_students,
      current_software,
    } = body;

    if (
      !slot_id ||
      !school_name ||
      !owner_name ||
      !email ||
      !phone ||
      !num_students ||
      !current_software
    ) {
      return json(400, { error: 'Missing required fields' });
    }

    if (!PHONE_PATTERN.test(String(phone))) {
      return json(400, { error: 'Phone must be exactly 10 digits with no parentheses, country codes, spaces, or hyphens.' });
    }

    const zone = wireZone(body.slot_format);
    const requestId = typeof body.request_id === 'string' && REQUEST_ID.test(body.request_id)
      ? body.request_id.toLowerCase()
      : randomUUID();

    const existing = await existingReservation(requestId, String(email));
    if (existing) {
      const start = slotInstantFromId(Number(`${existing.slot_date.replace(/-/g, '')}${existing.start_time.replace(':', '')}`), zone);
      if (!start) return json(400, { error: 'Invalid slot' });
      const { config } = await loadAvailability();
      const alerted = await notifyAdmin(bookingAlert({ key: requestId, owner_name: existing.owner_name,
        school_name: existing.school_name, start, timeZone: config.timezone }));
      return body.recovered === true ? json(202, { recorded: true, alerted }) : json(200, { ...existing, alerted });
    }

    if (body.recovered === true) {
      const start = slotInstantFromId(Number(slot_id), zone);
      if (!start) return json(400, { error: 'Invalid slot' });
      const { config } = await loadAvailability().catch(() => ({ config: DEFAULT_AVAILABILITY }));
      const alerted = await notifyAdmin(bookingAlert({
        key: requestId, owner_name, school_name, start, timeZone: config.timezone, late: true,
      }));
      return json(202, { recorded: true, alerted });
    }

    const { config } = await loadAvailability();
    const match = findSlotById(config, Number(slot_id), zone);
    if (!match) return json(404, { error: 'Slot not found' });
    if (!isWithinPolicy(match.start, config)) return json(409, { error: slotPolicyError(config) });

    const reservation = await reserveCall({ requestId, start: match.start, duration: config.slot_duration_minutes,
      email: String(email), school: String(school_name), owner: String(owner_name), slot: match.slot });
    if (reservation.conflict) return json(409, { error: 'This time has just been booked. Please choose another slot.' });

    const alerted = await notifyAdmin(bookingAlert({
      key: requestId, owner_name, school_name, start: match.start, timeZone: config.timezone,
    }));

    return json(201, {
      ...reservation.confirmation,
      alerted,
    });
  } catch (err: any) {
    console.error('Booking error:', err?.message || err);
    return json(500, { error: 'Booking failed. Please try again.' });
  }
};
