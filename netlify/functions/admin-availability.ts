import './envLoader';
import type { Context } from '@netlify/functions';
import { parseAvailabilityConfig } from '../../src/lib/availability';
import { isAdminRequest } from './lib/admin-auth';
import { DEFAULT_AVAILABILITY, loadAvailability, saveAvailability } from './lib/availability-store';
import { hasDatabaseConfig } from './lib/database';

// Reads and saves the booking schedule edited at /admin/availability-config.

const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store, max-age=0' };
const json = (status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), { status, headers });

export default async (req: Request, _context: Context) => {
  if (req.method !== 'POST') return json(405, { error: 'Method not allowed' });
  const body = await req.json().catch(() => null);
  if (!process.env.PASSWORD?.trim()) return json(500, { error: 'PASSWORD is not configured' });
  if (!isAdminRequest(req, body)) return json(401, { error: 'Invalid password' });

  try {
    if (body?.action === 'get') {
      const stored = await loadAvailability();
      return json(200, { ...stored, defaults: DEFAULT_AVAILABILITY, canSave: hasDatabaseConfig() });
    }

    if (body?.action === 'save') {
      if (!hasDatabaseConfig()) return json(503, { error: 'Database is not configured, so changes cannot be saved.' });
      const parsed = parseAvailabilityConfig(body.config);
      if (!parsed.ok) return json(400, { error: parsed.error });
      const stored = await saveAvailability(parsed.config);
      return json(200, { ...stored, defaults: DEFAULT_AVAILABILITY, canSave: true });
    }

    return json(400, { error: 'Unknown action' });
  } catch (err: any) {
    console.error('Availability admin request failed:', err?.message);
    return json(500, { error: 'Availability request failed' });
  }
};
