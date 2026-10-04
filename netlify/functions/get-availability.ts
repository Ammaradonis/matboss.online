import type { Context } from '@netlify/functions';
import { loadAvailability } from './lib/availability-store';
import { bookableSlotsForMonth, wireZone } from './slotGenerator';
import { reservedCalls } from './lib/booking-store';
import { slotStartsAt, slotEndsAt } from '../../src/lib/bookingRules';

const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };

// Site-wide kill switch for the fabricated social proof: MATBOSS_SYNTHETIC_PROOF=off.
// The browser cannot read this environment variable, so the decision is made here
// and sent with the schedule. Anything other than an explicit off/0/false/no keeps
// the setting the admin chose.
function syntheticProofEnabled(configured: boolean): boolean {
  const raw = process.env.MATBOSS_SYNTHETIC_PROOF?.trim().toLowerCase();
  if (!raw) return configured;
  return !['off', '0', 'false', 'no', 'disabled'].includes(raw);
}

// Open slots for one month, read from the schedule saved in /admin/availability-config.
// ?format=utc returns UTC slots plus the booking policy; older pages get Pacific slots.
// Booked slots carry the anonymous booker profile (style, approximate place) for social proof.
export default async (req: Request, _context: Context) => {
  const url = new URL(req.url);
  const year = parseInt(url.searchParams.get('year') || '');
  const month = parseInt(url.searchParams.get('month') || '');

  if (!year || !month || month < 1 || month > 12) {
    return new Response(JSON.stringify({ error: 'Invalid year or month parameter' }), { status: 400, headers });
  }

  try {
    const { config } = await loadAvailability();
    const zone = wireZone(url.searchParams.get('format'));
    const slots = bookableSlotsForMonth(config, year, month, zone);
    const reservations = slots.length ? await reservedCalls(slotStartsAt(slots[0], zone), slotEndsAt(slots[slots.length - 1], zone)) : [];
    return new Response(JSON.stringify({
      slots: slots.map(slot => {
        const start = slotStartsAt(slot, zone).getTime();
        const end = slotEndsAt(slot, zone).getTime();
        const reservation = reservations.find(row => new Date(row.starts_at).getTime() < end && new Date(row.ends_at).getTime() > start);
        if (!reservation) return slot;
        const { discipline, city, region, country } = reservation;
        return { ...slot, is_booked: true, booked_at: new Date(reservation.created_at).toISOString(),
          booked_by: { discipline, city, region, country } };
      }),
      timezone: zone,
      policy: { min_notice_hours: config.min_notice_hours, booking_window_days: config.booking_window_days },
      style: config.calendar_style,
      synthetic_proof: syntheticProofEnabled(config.synthetic_proof),
      // The fog is a browser-side effect, so the browser is told how strong to make it.
      fog: { densityPercent: config.fog_density_percent, minAvailablePerDay: config.fog_min_available },
    }), { status: 200, headers });
  } catch (err: any) {
    console.error('Error generating availability:', err?.message || err);
    return new Response(JSON.stringify({ error: 'Failed to generate availability' }), { status: 500, headers });
  }
};
