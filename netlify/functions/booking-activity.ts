import type { Context } from '@netlify/functions';
import { bookingActivity } from './lib/booking-store';

export default async (req: Request, _context: Context) => {
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' };
  if (req.method !== 'GET') return new Response(null, { status: 405, headers });
  try {
    return new Response(JSON.stringify(await bookingActivity()), { headers });
  } catch {
    return new Response(JSON.stringify({ error: 'Activity unavailable' }), { status: 503, headers });
  }
};
