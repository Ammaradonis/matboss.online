import './envLoader';
import type { Context } from '@netlify/functions';
import { isAdminRequest } from './lib/admin-auth';
import { hasDatabaseConfig } from './lib/database';
import {
  addExemption, forgetVisitor, listExemptions, removeExemption, visitorSummary,
} from './lib/visitor-store';

// Manages the visitor addresses that never see fabricated activity, shown as a
// table on /admin. Actions: list | add | remove | forget.
//
// An exempt address gets no stored identity, no rotating grid and no invented
// lines; it sees the honest calendar. Deleting a row puts it back in the pool.

const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store, max-age=0' };
const json = (status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), { status, headers });

export default async (req: Request, _context: Context) => {
  if (req.method !== 'POST') return json(405, { error: 'Method not allowed' });
  const body = await req.json().catch(() => null);
  if (!process.env.PASSWORD?.trim()) return json(500, { error: 'PASSWORD is not configured' });
  if (!isAdminRequest(req, body)) return json(401, { error: 'Invalid password' });

  const action = typeof body?.action === 'string' ? body.action : 'list';
  const ip = typeof body?.ip === 'string' ? body.ip.trim() : '';
  const note = typeof body?.note === 'string' && body.note.trim() ? body.note.trim().slice(0, 200) : null;

  try {
    if (action === 'list') {
      const [exemptions, summary] = await Promise.all([listExemptions(), visitorSummary().catch(() => ({ tracked: 0, last_seen: null }))]);
      return json(200, { exemptions, summary, canSave: hasDatabaseConfig() });
    }

    if (!hasDatabaseConfig()) return json(503, { error: 'Database is not configured, so this cannot be saved.' });
    if (!ip) return json(400, { error: 'An IP address is required.' });

    if (action === 'add') {
      await addExemption(ip, note);
    } else if (action === 'remove') {
      await removeExemption(ip);
    } else if (action === 'forget') {
      // Also drop any stored profile, so the address is treated as brand new.
      await forgetVisitor(ip);
    } else {
      return json(400, { error: 'Unknown action' });
    }

    const [exemptions, summary] = await Promise.all([listExemptions(), visitorSummary().catch(() => ({ tracked: 0, last_seen: null }))]);
    return json(200, { exemptions, summary, canSave: true });
  } catch (error) {
    const message = (error as Error)?.message ?? '';
    // Validation messages are safe to surface; anything else is not.
    const safe = /does not look like an IP|built in and cannot be removed/.test(message);
    if (!safe) console.error('Visitor exemptions failed:', message);
    return json(safe ? 400 : 500, { error: safe ? message : 'Could not update the exemption list.' });
  }
};
