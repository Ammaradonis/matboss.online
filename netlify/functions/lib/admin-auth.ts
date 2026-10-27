import { createHash, createHmac, timingSafeEqual } from 'crypto';

// /admin is guarded by the Netlify `PASSWORD`. Unlocking trades it for a
// short-lived signed session token so the admin pages need it only once.
// The signing key derives from PASSWORD, so changing it ends every session.

const SESSION_TTL_SECONDS = 12 * 60 * 60;
export const REMEMBER_TTL_SECONDS = 90 * 24 * 60 * 60;

function sameSecret(a: string, b: string): boolean {
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(a), digest(b));
}

/** True when the request carries the Netlify `PASSWORD` that guards /admin. */
export function isAdminPassword(password: unknown): boolean {
  const expected = process.env.PASSWORD?.trim();
  if (!expected || typeof password !== 'string') return false;
  return sameSecret(password, expected);
}

function sessionKey(): string | null {
  const password = process.env.PASSWORD?.trim();
  return password ? createHmac('sha256', password).update('matboss-admin-session-v1').digest('hex') : null;
}

export function issueAdminSession(): { token: string; expiresAt: string } | null {
  const key = sessionKey();
  if (!key) return null;
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const body = Buffer.from(JSON.stringify({ exp })).toString('base64url');
  const signature = createHmac('sha256', key).update(body).digest('base64url');
  return { token: `${body}.${signature}`, expiresAt: new Date(exp * 1000).toISOString() };
}

export function isAdminSession(token: unknown): boolean {
  const payload = readSignedToken(token);
  return payload !== null && payload.kind !== 'remember';
}

function readSignedToken(token: unknown): { exp: number; kind?: string; device?: string } | null {
  const key = sessionKey();
  if (!key || typeof token !== 'string' || token.length > 2048) return null;
  const [body, signature, extra] = token.split('.');
  if (!body || !signature || extra !== undefined) return null;
  if (!sameSecret(signature, createHmac('sha256', key).update(body).digest('base64url'))) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    return typeof payload?.exp === 'number' && payload.exp > Date.now() / 1000 ? payload : null;
  } catch {
    return null;
  }
}

export function isDeviceKey(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
}

export function issueRememberToken(device: string): string {
  const body = Buffer.from(JSON.stringify({ kind: 'remember',
    device: createHash('sha256').update(device).digest('hex'),
    exp: Math.floor(Date.now() / 1000) + REMEMBER_TTL_SECONDS,
  })).toString('base64url');
  return `${body}.${createHmac('sha256', sessionKey()!).update(body).digest('base64url')}`;
}

export function isRememberToken(token: unknown, device: unknown): boolean {
  const payload = readSignedToken(token);
  return isDeviceKey(device) && payload?.kind === 'remember' && typeof payload.device === 'string'
    && sameSecret(payload.device, createHash('sha256').update(device).digest('hex'));
}

// A notification's "Acknowledge" button acts on that one alert without an admin
// session (the service worker has none): the push carries a token bound to the alert id.
export function alertActionToken(alertId: string): string | null {
  const key = sessionKey();
  return key ? createHmac('sha256', key).update(`alert-action:${alertId}`).digest('base64url') : null;
}

export function isAlertActionToken(alertId: unknown, token: unknown): boolean {
  if (typeof alertId !== 'string' || typeof token !== 'string' || token.length > 128) return false;
  const expected = alertActionToken(alertId);
  return expected !== null && sameSecret(token, expected);
}

/** Accepts `Authorization: Bearer <session token>`, or the password itself in the body. */
export function isAdminRequest(req: Request, body: { password?: unknown } | null): boolean {
  const header = req.headers.get('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  return (token !== '' && isAdminSession(token)) || isAdminPassword(body?.password);
}
