import type { Context } from '@netlify/functions';
import { loadAvailability } from './lib/availability-store';
import { bookableSlotsForMonth, wireZone } from './slotGenerator';

const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };

// Open slots for one month, read from the schedule saved in /admin/availability-config.
// ?format=utc returns UTC slots plus the booking policy; older pages get Pacific slots.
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
    return new Response(JSON.stringify({
      slots: bookableSlotsForMonth(config, year, month, zone),
      timezone: zone,
      policy: { min_notice_hours: config.min_notice_hours, booking_window_days: config.booking_window_days },
    }), { status: 200, headers });
  } catch (err: any) {
    console.error('Error generating availability:', err?.message || err);
    return new Response(JSON.stringify({ error: 'Failed to generate availability' }), { status: 500, headers });
  }
};
