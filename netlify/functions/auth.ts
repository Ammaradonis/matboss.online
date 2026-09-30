import type { Context } from '@netlify/functions';
import { createHmac, timingSafeEqual } from 'crypto';
import Stripe from 'stripe';
import pool from './db';
import { hashPassword, verifyPassword } from './lib/password';

const headers = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'POST,OPTIONS',
};

// Session lifetime. Tokens are stateless HMAC tokens; expiry is enforced on verify.
const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days
const MIN_PASSWORD_LENGTH = 8;

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), { status, headers });
}

function readEnv(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

function hasDatabaseConfig(): boolean {
  return Boolean(
    process.env.DATABASE_URL
    || process.env.DB_HOST
    || process.env.DB_NAME
    || process.env.DB_USER
    || process.env.DB_PASSWORD,
  );
}

function normalizeEmail(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

/**
 * Server-only secret used to sign session tokens. Prefers an explicit
 * AUTH_SESSION_SECRET, but falls back to deriving a stable key from another
 * high-entropy server secret so the feature works without extra configuration.
 * Returns null only when no usable secret material exists at all.
 */
function getSessionSecret(): string | null {
  const explicit = readEnv('AUTH_SESSION_SECRET') || readEnv('SESSION_SECRET');
  if (explicit) return explicit;

  const base = readEnv('STRIPE_WEBHOOK_SECRET')
    || readEnv('STRIPE_SECRET_KEY')
    || readEnv('DATABASE_URL')
    || readEnv('DB_PASSWORD');
  if (!base) return null;

  // Derive a dedicated key so the session secret is namespaced away from the
  // original credential it is derived from.
  return createHmac('sha256', base).update('matboss-account-session-v1').digest('hex');
}

/* ─── Stateless session tokens: base64url(payload).base64url(hmac) ─── */
interface SessionPayload {
  uid: string;
  email: string;
  exp: number; // unix seconds
}

function signSession(payload: SessionPayload, secret: string): string {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifySession(token: string, secret: string): SessionPayload | null {
  const dot = token.indexOf('.');
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);

  const expectedSig = createHmac('sha256', secret).update(body).digest();
  const providedSig = Buffer.from(sig, 'base64url');
  if (expectedSig.length !== providedSig.length || !timingSafeEqual(expectedSig, providedSig)) {
    return null;
  }

  let payload: SessionPayload;
  try {
    payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!payload?.uid || typeof payload.exp !== 'number') return null;
  if (payload.exp * 1000 < Date.now()) return null;
  return payload;
}

function extractToken(req: Request, body: Record<string, unknown>): string {
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization');
  if (authHeader && /^Bearer\s+/i.test(authHeader)) {
    return authHeader.replace(/^Bearer\s+/i, '').trim();
  }
  return typeof body.token === 'string' ? body.token.trim() : '';
}

interface AccountRow {
  user_id: string;
  email: string;
  owner_name: string;
  phone: string | null;
  status: string;
  email_verified_at: string | null;
  created_at: string;
  password_hash: string | null;
}

function publicAccount(row: AccountRow) {
  return {
    email: row.email,
    owner_name: row.owner_name,
    phone: row.phone,
    status: row.status,
    email_verified: Boolean(row.email_verified_at),
    created_at: row.created_at,
  };
}

async function getAccountByEmail(email: string): Promise<AccountRow | null> {
  const result = await pool.query<AccountRow>(
    `SELECT user_id, email, owner_name, phone, status, email_verified_at, created_at, password_hash
     FROM users WHERE email = $1 LIMIT 1`,
    [email],
  );
  return result.rows[0] ?? null;
}

async function getAccountById(userId: string): Promise<AccountRow | null> {
  const result = await pool.query<AccountRow>(
    `SELECT user_id, email, owner_name, phone, status, email_verified_at, created_at, password_hash
     FROM users WHERE user_id = $1 LIMIT 1`,
    [userId],
  );
  return result.rows[0] ?? null;
}

/* ─── Payment-provider membership status for the dashboard ─── */
const ACTIVE_SUB_STATUSES = new Set(['active', 'trialing', 'past_due', 'paused']);

type Membership = {
  active: boolean;
  status: string | null;
  plan: string | null;
  current_period_end: string | null;
};

async function getMembership(email: string): Promise<Membership | null> {
  let paypalMembership: Membership | null = null;
  // Dedicated PayPal card subscriptions are maintained by verified PayPal API
  // responses, the renewal job and webhooks. Stripe-only accounts keep their
  // existing lookup behavior.
  const paypalTable = await pool.query("SELECT to_regclass('public.paypal_checkouts') AS name");
  if (paypalTable.rows[0]?.name) {
    const paypal = await pool.query(`SELECT p.status, p.next_billing_time
      FROM paypal_checkouts p JOIN users u ON u.user_id = p.user_id
      WHERE u.email = $1 AND p.paid_at IS NOT NULL
      ORDER BY (p.status IN ('ACTIVE', 'PAST_DUE')) DESC, p.created_at DESC LIMIT 1`, [email]);
    if (paypal.rows[0]) {
      const subscription = paypal.rows[0];
      paypalMembership = {
        active: subscription.status === 'ACTIVE' || subscription.status === 'PAST_DUE',
        status: String(subscription.status).toLowerCase(),
        plan: 'MatBoss Enrollment Engine (PayPal)',
        current_period_end: subscription.next_billing_time ? new Date(subscription.next_billing_time).toISOString() : null,
      };
      if (paypalMembership.active) return paypalMembership;
    }
  }
  const key = readEnv('STRIPE_SECRET_KEY');
  if (!key) return paypalMembership;

  try {
    const stripe = new Stripe(key, { apiVersion: '2026-03-25.dahlia' });
    const customers = await stripe.customers.list({ email, limit: 1 });
    const customer = customers.data[0];
    if (!customer) return paypalMembership || { active: false, status: null, plan: null, current_period_end: null };

    const subs = await stripe.subscriptions.list({ customer: customer.id, status: 'all', limit: 10 });
    const sub = subs.data.find((s) => ACTIVE_SUB_STATUSES.has(s.status)) ?? subs.data[0];
    if (!sub) return paypalMembership || { active: false, status: null, plan: null, current_period_end: null };
    if (!ACTIVE_SUB_STATUSES.has(sub.status) && paypalMembership) return paypalMembership;

    const periodEnd = (sub as Stripe.Subscription & { current_period_end?: number }).current_period_end
      ?? sub.items.data[0]?.current_period_end
      ?? null;

    return {
      active: ACTIVE_SUB_STATUSES.has(sub.status),
      status: sub.status,
      plan: sub.items.data[0]?.price?.nickname || sub.items.data[0]?.price?.id || null,
      current_period_end: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
    };
  } catch (err: any) {
    console.error('Membership lookup failed:', err?.message);
    return paypalMembership;
  }
}

/* ─── Handlers ─── */
async function handleLogin(body: Record<string, unknown>, secret: string): Promise<Response> {
  const email = normalizeEmail(body.email);
  const password = typeof body.password === 'string' ? body.password : '';

  if (!email || !password) {
    return json(400, { error: 'Email and password are required' });
  }

  const account = await getAccountByEmail(email);
  // Generic message — never reveal whether the email exists or has a password set.
  if (!account || !verifyPassword(password, account.password_hash)) {
    return json(401, { error: 'Invalid email or password' });
  }

  const token = signSession(
    { uid: account.user_id, email: account.email, exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS },
    secret,
  );

  return json(200, { success: true, token, account: publicAccount(account) });
}

async function handleMe(req: Request, body: Record<string, unknown>, secret: string): Promise<Response> {
  const token = extractToken(req, body);
  const session = token ? verifySession(token, secret) : null;
  if (!session) return json(401, { error: 'Session expired. Please log in again.' });

  const account = await getAccountById(session.uid);
  if (!account) return json(401, { error: 'Account no longer exists' });

  const membership = await getMembership(account.email);
  return json(200, { success: true, account: publicAccount(account), membership });
}

async function handleChangePassword(req: Request, body: Record<string, unknown>, secret: string): Promise<Response> {
  const token = extractToken(req, body);
  const session = token ? verifySession(token, secret) : null;
  if (!session) return json(401, { error: 'Session expired. Please log in again.' });

  const currentPassword = typeof body.current_password === 'string' ? body.current_password : '';
  const newPassword = typeof body.new_password === 'string' ? body.new_password : '';

  if (!currentPassword || !newPassword) {
    return json(400, { error: 'Current and new password are required' });
  }
  if (newPassword.length < MIN_PASSWORD_LENGTH) {
    return json(400, { error: `New password must be at least ${MIN_PASSWORD_LENGTH} characters` });
  }

  const account = await getAccountById(session.uid);
  if (!account) return json(401, { error: 'Account no longer exists' });

  // Per product requirement: changes apply once the current password is confirmed,
  // with no email verification step.
  if (!verifyPassword(currentPassword, account.password_hash)) {
    return json(401, { error: 'Current password is incorrect' });
  }
  if (verifyPassword(newPassword, account.password_hash)) {
    return json(400, { error: 'New password must be different from the current password' });
  }

  await pool.query(
    'UPDATE users SET password_hash = $1, updated_at = NOW() WHERE user_id = $2',
    [hashPassword(newPassword), account.user_id],
  );

  return json(200, { success: true, message: 'Password updated' });
}

export default async (req: Request, _context: Context) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers });
  }
  if (req.method !== 'POST') {
    return json(405, { error: 'Method not allowed' });
  }

  if (!hasDatabaseConfig()) {
    return json(500, { error: 'Database is required for account access' });
  }

  const secret = getSessionSecret();
  if (!secret) {
    console.error('Auth unavailable: no AUTH_SESSION_SECRET (or derivable server secret) is configured.');
    return json(503, { error: 'Account login is temporarily unavailable' });
  }

  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = typeof body.action === 'string' ? body.action : 'login';

    if (action === 'login') return await handleLogin(body, secret);
    if (action === 'me') return await handleMe(req, body, secret);
    if (action === 'change-password') return await handleChangePassword(req, body, secret);

    return json(400, { error: `Unsupported auth action: ${action}` });
  } catch (err: any) {
    console.error('Auth function failed:', err?.message, err?.stack);
    return json(500, { error: 'Authentication request failed' });
  }
};
