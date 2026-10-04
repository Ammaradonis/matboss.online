import './envLoader';
import type { Context } from '@netlify/functions';
import { isAdminPassword, issueAdminSession, isDeviceKey, issueRememberToken, isRememberToken, REMEMBER_TTL_SECONDS } from './lib/admin-auth';

const COOKIE = '__Secure-matboss-admin-device';
const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store, max-age=0' };
const cookie = (value: string, age: number) =>
  COOKIE + '=' + value + '; Path=/.netlify/functions/admin-session; HttpOnly; Secure; SameSite=Strict; Max-Age=' + age;

export default async (req: Request, _context: Context) => {
  const json = (status: number, body: unknown, setCookie?: string) => new Response(JSON.stringify(body), {
    status, headers: { ...headers, ...(setCookie ? { 'Set-Cookie': setCookie } : {}) },
  });
  if (req.method !== 'POST') return json(405, { error: 'Method not allowed' });
  const origin = req.headers.get('origin');
  if ((origin && origin !== new URL(req.url).origin) || req.headers.get('sec-fetch-site') === 'cross-site') {
    return json(403, { error: 'Invalid origin' });
  }
  const body = await req.json().catch(() => null);
  if (body?.action === 'logout') return json(200, { locked: true }, cookie('', 0));
  if (!process.env.PASSWORD?.trim()) return json(503, { error: 'Admin access is not configured' });
  if (body?.action === 'refresh') {
    const token = req.headers.get('cookie')?.split(';').map(v => v.trim()).find(v => v.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
    if (!isRememberToken(token, body.deviceKey)) return json(401, { error: 'Unlock this device again' });
    return json(200, issueAdminSession(), cookie(issueRememberToken(body.deviceKey), REMEMBER_TTL_SECONDS));
  }
  if (!isAdminPassword(body?.password)) return json(401, { error: 'Invalid password' });
  if (body?.remember === true && !isDeviceKey(body.deviceKey)) return json(400, { error: 'Invalid device' });
  return json(200, issueAdminSession(), body?.remember === true
    ? cookie(issueRememberToken(body.deviceKey), REMEMBER_TTL_SECONDS) : undefined);
};
