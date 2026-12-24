import './envLoader';
import type { Context } from '@netlify/functions';
import { parseHolidayLooks } from '../../src/lib/holidayLooks';
import { isAdminRequest } from './lib/admin-auth';
import { hasDatabaseConfig } from './lib/database';
import { loadHolidayLooks, saveHolidayLooks } from './lib/holiday-store';

// Reads and saves the Christmas looks switched at /admin/christmas.

const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store, max-age=0' };
const json = (status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), { status, headers });

export default async (req: Request, _context: Context) => {
  if (req.method !== 'POST') return json(405, { error: 'Method not allowed' });
  const body = await req.json().catch(() => null);
  if (!process.env.PASSWORD?.trim()) return json(500, { error: 'PASSWORD is not configured' });
  if (!isAdminRequest(req, body)) return json(401, { error: 'Invalid password' });

  try {
    if (body?.action === 'get') return json(200, { looks: await loadHolidayLooks({ fresh: true }) });
    if (body?.action === 'save') {
      if (!hasDatabaseConfig()) return json(503, { error: 'Database is not configured, so changes cannot be saved.' });
      const looks = parseHolidayLooks(body.looks);
      if (!looks) return json(400, { error: 'Unknown look' });
      return json(200, { looks: await saveHolidayLooks(looks) });
    }
    return json(400, { error: 'Unknown action' });
  } catch (err: any) {
    console.error('Holiday admin request failed:', err?.message);
    return json(500, { error: 'Christmas looks request failed' });
  }
};
