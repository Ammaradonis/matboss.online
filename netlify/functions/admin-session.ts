import './envLoader';
import type { Context } from '@netlify/functions';
import { isAdminPassword, issueAdminSession } from './lib/admin-auth';

// Exchanges the /admin password for a 12-hour session token.

const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store, max-age=0' };

export default async (req: Request, _context: Context) => {
  if (req.method !== 'POST') return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers });
  const body = await req.json().catch(() => null);
  if (!process.env.PASSWORD?.trim()) {
    return new Response(JSON.stringify({ error: 'PASSWORD is not configured' }), { status: 500, headers });
  }
  if (!isAdminPassword(body?.password)) {
    return new Response(JSON.stringify({ error: 'Invalid password' }), { status: 401, headers });
  }
  return new Response(JSON.stringify(issueAdminSession()), { status: 200, headers });
};
