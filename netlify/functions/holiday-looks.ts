import './envLoader';
import type { Context } from '@netlify/functions';
import { loadHolidayLooks } from './lib/holiday-store';

// Public: the Christmas looks that are on. The homepage shows its normal design on any error.
export default async (req: Request, _context: Context) => {
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  if (req.method !== 'GET') return new Response(null, { status: 405, headers });
  try {
    return new Response(JSON.stringify({ looks: await loadHolidayLooks() }), { headers });
  } catch (err: any) {
    console.error('Holiday looks unavailable:', err?.message);
    return new Response(JSON.stringify({ error: 'Looks unavailable' }), { status: 503, headers });
  }
};
