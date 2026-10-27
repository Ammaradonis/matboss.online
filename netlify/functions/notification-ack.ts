import './envLoader';
import type { Context } from '@netlify/functions';
import { isAlertActionToken } from './lib/admin-auth';
import { hasDatabaseConfig } from './lib/database';
import { markEvents } from './lib/notify-feed';

// The "Acknowledge" button on a phone notification. The service worker has no
// admin session, so the push carries a token that only acknowledges that one
// alert (an HMAC of its id, keyed by the admin password): it stops the alert's
// escalation and marks it read, and can do nothing else.

const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
const json = (status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), { status, headers });

export default async (req: Request, _context: Context) => {
  if (req.method !== 'POST') return json(405, { error: 'Method not allowed' });
  const body = await req.json().catch(() => null);
  if (!isAlertActionToken(body?.id, body?.token)) return json(401, { error: 'Invalid token' });
  if (!hasDatabaseConfig()) return json(503, { error: 'Database is not configured' });
  try {
    await markEvents([body.id], 'acknowledge');
    return json(200, { acknowledged: true });
  } catch (err: any) {
    console.error('Notification acknowledge failed:', err?.message);
    return json(500, { error: 'Acknowledge failed' });
  }
};
