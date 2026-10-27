import './envLoader';
import type { Context } from '@netlify/functions';
import { isAdminRequest } from './lib/admin-auth';
import { hasDatabaseConfig } from './lib/database';
import { BlockedUrlError, assertPublicUrl } from './lib/monitor-net';
import { addRegionPresets, checkMonitorNow, seedDefaultMonitors, testMonitor } from './lib/monitor-runner';
import {
  createManualWindow, createMonitor, deleteMonitor, getMonitor, listMonitors, listWindows, recentChecks, resetBaseline,
  setMonitorEnabled, setWindowStatus, updateMonitor, type MonitorRow,
} from './lib/monitor-store';
import { wakeEngine } from './lib/notify-engine';
import { loadNotificationSettings } from './lib/notify-settings';
import { MONITOR_BRANDS, parseMonitorInput } from '../../src/lib/monitorModel';
import { SHOPPING_REGIONS } from '../../src/lib/notificationModel';

// Website monitors at /admin/monitors: list, add, edit, pause, resume, test,
// check now, reset the baseline, delete; the Apple and Samsung starter sources
// per region; and watch windows (confirm a detected preorder or launch date, or
// add one). Every action requires an admin session.

const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store, max-age=0' };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A monitor without its stored snapshot, plus a short summary of what the snapshot holds. */
function view(row: MonitorRow) {
  const { baseline, lock_until: _lock, etag: _etag, last_modified: _lm, ...rest } = row;
  const snapshot = baseline?.snapshot;
  const summary = !snapshot ? null : snapshot.kind === 'feed'
    ? { kind: 'feed', title: snapshot.title, items: snapshot.items.length, latest: snapshot.items[0]?.title ?? null }
    : {
      kind: 'page', title: snapshot.title, section: snapshot.section, availability: snapshot.availability,
      products: Object.keys(snapshot.products).length, prices: snapshot.prices.length, dates: snapshot.dates.length,
      offers: snapshot.promos.length, links: Object.keys(snapshot.links).length,
      preorderButtons: snapshot.ctas.filter((c) => c.kind === 'preorder' || c.kind === 'reserve').length,
      buyButtons: snapshot.ctas.filter((c) => c.kind === 'buy').length,
    };
  return { ...rest, summary };
}

async function listPayload() {
  const [monitors, windows] = await Promise.all([listMonitors(), listWindows()]);
  return { monitors: monitors.map(view), windows, regions: SHOPPING_REGIONS };
}

async function validatedInput(raw: unknown) {
  const parsed = parseMonitorInput(raw);
  if (!parsed.ok) return { error: parsed.error };
  try {
    await assertPublicUrl(parsed.monitor.url);
  } catch (error) {
    if (error instanceof BlockedUrlError) return { error: error.message };
    throw error;
  }
  return { monitor: parsed.monitor };
}

export default async (req: Request, _context: Context) => {
  if (req.method !== 'POST') return json(405, { error: 'Method not allowed' });
  const body = await req.json().catch(() => null);
  if (!process.env.PASSWORD?.trim()) return json(500, { error: 'PASSWORD is not configured' });
  if (!isAdminRequest(req, body)) return json(401, { error: 'Invalid password' });
  if (!hasDatabaseConfig()) return json(503, { error: 'Database is not configured' });
  const id = typeof body?.id === 'string' && UUID.test(body.id) ? body.id : null;

  try {
    switch (body?.action) {
      case 'list': {
        await seedDefaultMonitors(await loadNotificationSettings());
        return json(200, await listPayload());
      }

      case 'get': {
        if (!id) return json(400, { error: 'Invalid monitor' });
        const row = await getMonitor(id);
        if (!row) return json(404, { error: 'This monitor no longer exists.' });
        return json(200, { monitor: view(row), checks: await recentChecks(id), snapshot: row.baseline?.snapshot ?? null });
      }

      case 'create': {
        const input = await validatedInput(body.monitor);
        if (!input.monitor) return json(400, { error: input.error });
        await createMonitor(input.monitor);
        wakeEngine();
        return json(200, await listPayload());
      }

      case 'update': {
        if (!id) return json(400, { error: 'Invalid monitor' });
        const input = await validatedInput(body.monitor);
        if (!input.monitor) return json(400, { error: input.error });
        if (!(await updateMonitor(id, input.monitor))) return json(404, { error: 'This monitor no longer exists.' });
        wakeEngine();
        return json(200, await listPayload());
      }

      case 'pause':
      case 'resume': {
        if (!id || !(await setMonitorEnabled(id, body.action === 'resume'))) return json(404, { error: 'This monitor no longer exists.' });
        return json(200, await listPayload());
      }

      case 'reset-baseline': {
        if (!id || !(await resetBaseline(id))) return json(404, { error: 'This monitor no longer exists.' });
        return json(200, await listPayload());
      }

      case 'delete': {
        if (!id || !(await deleteMonitor(id))) return json(404, { error: 'This monitor no longer exists.' });
        return json(200, await listPayload());
      }

      case 'check': {
        if (!id) return json(400, { error: 'Invalid monitor' });
        const result = await checkMonitorNow(id, await loadNotificationSettings());
        if (!result) return json(409, { error: 'This monitor is being checked right now. Try again in a minute.' });
        return json(200, { result, ...(await listPayload()) });
      }

      case 'test': {
        const input = await validatedInput(body.monitor);
        if (!input.monitor) return json(400, { error: input.error });
        return json(200, { preview: await testMonitor(input.monitor, await loadNotificationSettings()) });
      }

      case 'add-presets': {
        if (!SHOPPING_REGIONS.includes(body.region)) return json(400, { error: 'Pick a supported region.' });
        const added = await addRegionPresets(body.region);
        wakeEngine();
        return json(200, { added, ...(await listPayload()) });
      }

      case 'confirm-window':
      case 'dismiss-window': {
        if (!id || !(await setWindowStatus(id, body.action === 'confirm-window' ? 'confirmed' : 'dismissed'))) {
          return json(404, { error: 'This watch window no longer exists.' });
        }
        wakeEngine();
        return json(200, await listPayload());
      }

      case 'add-window': {
        const w = body.window ?? {};
        const startsAt = new Date(typeof w.start === 'string' ? w.start : NaN);
        const endsAt = new Date(typeof w.end === 'string' ? w.end : NaN);
        const title = typeof w.title === 'string' ? w.title.trim() : '';
        if (!MONITOR_BRANDS.includes(w.brand)) return json(400, { error: 'Pick the manufacturer.' });
        if (!title) return json(400, { error: 'Describe the window, for example "iPhone preorders".' });
        if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) {
          return json(400, { error: 'Pick a start and an end after it.' });
        }
        if (endsAt.getTime() - startsAt.getTime() > 3 * 86_400_000) return json(400, { error: 'A watch window can last at most 3 days.' });
        if (endsAt.getTime() < Date.now()) return json(400, { error: 'This window is already over.' });
        const region = typeof w.region === 'string' && /^[A-Z]{2,3}$/.test(w.region) ? w.region : null;
        await createManualWindow({ brand: w.brand, region, title, startsAt, endsAt });
        wakeEngine();
        return json(200, await listPayload());
      }

      default:
        return json(400, { error: 'Unknown action' });
    }
  } catch (err: any) {
    console.error('Admin monitors request failed:', err?.message);
    return json(500, { error: 'Monitors request failed' });
  }
};
