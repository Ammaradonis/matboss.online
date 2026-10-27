import './envLoader';
import type { Context } from '@netlify/functions';
import { isAdminRequest } from './lib/admin-auth';
import {
  getVapidKeys, hasDatabaseConfig, listDevices, recentAlerts, removeDevice, saveDevice, sendTestAlert,
} from './lib/admin-alerts';
import { holidayReminderSchedule } from './lib/holidays';
import { loadNotificationSettings } from './lib/notify-settings';

// Admin phone alerts: device registration, the alert log, the holiday reminder
// schedule, and test pushes. Every action requires an admin session (or the /admin password).

const headers = {
  'Content-Type': 'application/json',
  'Cache-Control': 'private, no-store, max-age=0',
};

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), { status, headers });
}

function base64UrlBytes(value: unknown, length: number): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]+={0,2}$/.test(value)
    && Buffer.from(value, 'base64url').length === length;
}

function parseSubscription(value: any) {
  const endpoint = value?.endpoint;
  const p256dh = value?.keys?.p256dh;
  const auth = value?.keys?.auth;
  if (typeof endpoint !== 'string' || endpoint.length > 2048) return null;
  try {
    if (new URL(endpoint).protocol !== 'https:') return null;
  } catch {
    return null;
  }
  if (!base64UrlBytes(p256dh, 65) || !base64UrlBytes(auth, 16)) return null;
  return { endpoint, p256dh, auth };
}

async function state(): Promise<Record<string, unknown>> {
  const [keys, devices, alerts, holidays] = await Promise.all([
    getVapidKeys(), listDevices(), recentAlerts(), loadNotificationSettings().then((settings) => holidayReminderSchedule(settings)),
  ]);
  return { publicKey: keys.publicKey, devices, alerts, holidays };
}

export default async (req: Request, _context: Context) => {
  if (req.method !== 'POST') return json(405, { error: 'Method not allowed' });
  const body = await req.json().catch(() => null);

  if (!process.env.PASSWORD?.trim()) return json(500, { error: 'PASSWORD is not configured' });
  if (!isAdminRequest(req, body)) return json(401, { error: 'Invalid password' });
  if (!hasDatabaseConfig()) return json(503, { error: 'Database is not configured' });

  try {
    switch (body.action) {
      case 'status':
        return json(200, await state());

      case 'subscribe': {
        const subscription = parseSubscription(body.subscription);
        if (!subscription) return json(400, { error: 'Invalid push subscription' });
        const label = typeof body.label === 'string' ? body.label.trim().slice(0, 80) : '';
        await saveDevice(subscription, label);
        return json(200, await state());
      }

      case 'unsubscribe': {
        if (typeof body.endpoint !== 'string') return json(400, { error: 'Missing endpoint' });
        await removeDevice(body.endpoint);
        return json(200, await state());
      }

      case 'test': {
        const result = await sendTestAlert();
        return json(200, { result, ...(await state()) });
      }

      default:
        return json(400, { error: 'Unknown action' });
    }
  } catch (err: any) {
    console.error('Admin push request failed:', err?.message);
    return json(500, { error: 'Admin alerts request failed' });
  }
};
