import type { Context } from '@netlify/functions';
import { randomUUID } from 'crypto';
import { isWithinPolicy, slotPolicyError } from '../../src/lib/availability';
import { findSlotById, slotInstantFromId, wireZone } from './slotGenerator';
import { bookingAlert, notifyAdmin } from './lib/admin-alerts';
import { DEFAULT_AVAILABILITY, loadAvailability } from './lib/availability-store';
import { existingReservation, reserveCall, type BookerProfile } from './lib/booking-store';
import { inferDiscipline, isDiscipline } from '../../src/lib/bookingProof';
import { BOOKING_PHONE_ERROR, normalizeBookingPhone } from '../../src/lib/bookingPhone';

const REQUEST_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const headers = { 'Content-Type': 'application/json' };
const json = (status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), { status, headers });

// The anonymous side of a booking, shown as calendar social proof: the style the owner
// picked (or their school name states), the IP-approximate place, and the school size.
function bookerProfile(body: Record<string, unknown>, context: Context | undefined): BookerProfile {
  const geo = (context?.geo ?? {}) as { city?: unknown; subdivision?: { code?: unknown }; country?: { code?: unknown } };
  const code = (value: unknown, pattern: RegExp) => (typeof value === 'string' && pattern.test(value.trim()) ? value.trim().toUpperCase() : null);
  const city = typeof geo.city === 'string' && /^[\p{L}\p{M} .'’-]{1,60}$/u.test(geo.city.trim()) ? geo.city.trim() : null;
  const students = Number(body.num_students);
  return {
    discipline: isDiscipline(body.discipline) ? body.discipline : inferDiscipline(body.school_name, body.website),
    city,
    region: code(geo.subdivision?.code, /^(US-)?[A-Z0-9]{1,3}$/i)?.replace(/^US-/, '') ?? null,
    country: code(geo.country?.code, /^[A-Z]{2}$/i),
    students: Number.isInteger(students) && students > 0 && students < 100_000 ? students : null,
  };
}

// Books a slot from the saved schedule and alerts the admin's phone.
//
// `request_id` is generated once per booking in the browser, so retries of the
// same booking alert once. `recovered: true` is the browser re-sending a booking
// the visitor already saw confirmed, because the first attempt never reached
// the server or its alert did not go out; it is only alerted, not re-validated.
// `alerted: false` in a response tells the browser to keep re-sending.
export default async (req: Request, context: Context) => {
  if (req.method !== 'POST') return json(405, { error: 'Method not allowed' });

  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') return json(400, { error: 'Invalid request' });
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

    const normalizedPhone = normalizeBookingPhone(phone, body.phone_country === 'GB' ? 'GB' : 'US');
    if (!normalizedPhone) {
      return json(400, { error: BOOKING_PHONE_ERROR });
    }
    body.phone = normalizedPhone;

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
      email: String(email), school: String(school_name), owner: String(owner_name), slot: match.slot,
      profile: bookerProfile(body, context) });
    if (reservation.conflict) {
      // Two people wanted the same time: worth knowing, not worth a ping.
      await notifyAdmin({
        key: `booking-conflict:${requestId}`, kind: 'booking', category: 'booking', severity: 'low',
        title: 'Booking conflict', body: `A visitor picked ${match.start.toISOString().slice(0, 16).replace('T', ' ')} UTC, which had just been booked, and was asked to choose another time.`,
        source: { name: 'Booking calendar', routing: { severity: null, push: 'never', quietBypass: false, maxPerHour: null, cooldownMinutes: null } },
        details: { slotStart: match.start.toISOString() },
      });
      return json(409, { error: 'This time has just been booked. Please choose another slot.' });
    }

    const alerted = await notifyAdmin(bookingAlert({
      key: requestId, owner_name, school_name, start: match.start, timeZone: config.timezone,
    }));

    return json(201, {
      ...reservation.confirmation,
      alerted,
    });
  } catch (err: any) {
    console.error('Booking error:', err?.message || err);
    // One alert per hour at most: a broken booking path needs fixing, not a flood.
    await notifyAdmin({
      key: `booking-error:${new Date().toISOString().slice(0, 13)}`, kind: 'system', category: 'system', severity: 'high',
      title: 'A booking attempt failed', body: `The calendar could not save a booking: ${String(err?.message || err).slice(0, 200)}\nThe visitor was asked to try again.`,
      push: { title: 'A booking attempt failed', body: 'The calendar could not save a booking. Open MatBoss Admin for details.' },
    });
    return json(500, { error: 'Booking failed. Please try again.' });
  }
};
