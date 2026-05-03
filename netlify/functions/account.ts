import type { Context } from '@netlify/functions';
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'crypto';
import pool from './db';

const headers = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'POST,OPTIONS',
};

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), { status, headers });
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

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${hash}`;
}

function hashOtp(code: string): string {
  return createHash('sha256').update(code).digest('hex');
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a, 'hex');
  const right = Buffer.from(b, 'hex');
  return left.length === right.length && timingSafeEqual(left, right);
}

function createOtp(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

async function ensureAccountTables(): Promise<void> {
  if (!hasDatabaseConfig()) return;

  await pool.query('CREATE EXTENSION IF NOT EXISTS pgcrypto');
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      email TEXT UNIQUE NOT NULL,
      owner_name TEXT NOT NULL,
      phone TEXT,
      status TEXT NOT NULL DEFAULT 'pending_verification',
      email_verified_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT');
  await pool.query(`
    CREATE TABLE IF NOT EXISTS otp_tokens (
      otp_token_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID REFERENCES users(user_id) ON DELETE CASCADE,
      email TEXT NOT NULL,
      token_hash TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      expires_at TIMESTAMPTZ NOT NULL,
      consumed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}

async function sendOtpEmail(payload: {
  email: string;
  ownerName: string;
  schoolName: string;
  code: string;
}): Promise<boolean> {
  const url = process.env.OTP_EMAIL_WEBHOOK;
  if (!url) return false;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: payload.email,
      owner_name: payload.ownerName,
      school_name: payload.schoolName,
      otp_code: payload.code,
      expires_in_minutes: 30,
    }),
  });

  if (!res.ok) {
    console.error(`OTP email webhook returned ${res.status}: ${await res.text()}`);
    return false;
  }

  return true;
}

async function createOrResendOtp(body: any): Promise<Response> {
  const email = normalizeEmail(body.email);
  const ownerName = typeof body.owner_name === 'string' ? body.owner_name.trim() : '';
  const schoolName = typeof body.school_name === 'string' ? body.school_name.trim() : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!email || !ownerName || !schoolName) {
    return json(400, { error: 'Missing account details' });
  }

  if (body.action === 'signup' && password.length < 8) {
    return json(400, { error: 'Password must be at least 8 characters' });
  }

  if (!hasDatabaseConfig()) {
    return json(500, { error: 'Database is required for account verification' });
  }

  await ensureAccountTables();

  const userResult = await pool.query(
    `
      INSERT INTO users (email, owner_name, phone, status, password_hash, updated_at)
      VALUES ($1, $2, $3, 'pending_verification', $4, NOW())
      ON CONFLICT (email)
      DO UPDATE SET
        owner_name = EXCLUDED.owner_name,
        phone = EXCLUDED.phone,
        password_hash = COALESCE(EXCLUDED.password_hash, users.password_hash),
        status = CASE
          WHEN users.email_verified_at IS NOT NULL THEN users.status
          ELSE 'pending_verification'
        END,
        updated_at = NOW()
      RETURNING user_id, email_verified_at, status
    `,
    [email, ownerName, phone, password ? hashPassword(password) : null],
  );

  if (userResult.rows[0]?.email_verified_at) {
    return json(200, {
      success: true,
      status: 'verified',
      duplicate: true,
      message: 'Email is already verified.',
    });
  }

  const code = createOtp();
  await pool.query(
    `
      INSERT INTO otp_tokens (user_id, email, token_hash, expires_at)
      VALUES ($1, $2, $3, NOW() + INTERVAL '30 minutes')
    `,
    [userResult.rows[0].user_id, email, hashOtp(code)],
  );

  const emailSent = await sendOtpEmail({ email, ownerName, schoolName, code });
  const exposeDevCode = process.env.NETLIFY_DEV === 'true' || process.env.NODE_ENV !== 'production';

  return json(200, {
    success: true,
    status: 'pending_verification',
    emailSent,
    expiresInMinutes: 30,
    devCode: exposeDevCode ? code : undefined,
  });
}

async function verifyOtp(body: any): Promise<Response> {
  const email = normalizeEmail(body.email);
  const code = typeof body.otp === 'string' ? body.otp.trim() : '';

  if (!email || !/^\d{6}$/.test(code)) {
    return json(400, { error: 'Enter the 6-digit verification code' });
  }

  if (!hasDatabaseConfig()) {
    return json(500, { error: 'Database is required for account verification' });
  }

  await ensureAccountTables();
  const tokenResult = await pool.query(
    `
      SELECT otp_token_id, user_id, token_hash, attempts
      FROM otp_tokens
      WHERE email = $1
        AND consumed_at IS NULL
        AND expires_at > NOW()
      ORDER BY created_at DESC
      LIMIT 1
    `,
    [email],
  );

  const token = tokenResult.rows[0];
  if (!token) {
    return json(400, { error: 'Verification code expired. Request a new one.' });
  }

  if (token.attempts >= 5) {
    return json(429, { error: 'Too many attempts. Request a new code.' });
  }

  if (!safeEqual(token.token_hash, hashOtp(code))) {
    await pool.query(
      'UPDATE otp_tokens SET attempts = attempts + 1 WHERE otp_token_id = $1',
      [token.otp_token_id],
    );
    return json(401, { error: 'Incorrect verification code' });
  }

  await pool.query('UPDATE otp_tokens SET consumed_at = NOW() WHERE otp_token_id = $1', [token.otp_token_id]);
  await pool.query(
    `
      UPDATE users
      SET status = 'verified',
        email_verified_at = COALESCE(email_verified_at, NOW()),
        updated_at = NOW()
      WHERE user_id = $1
    `,
    [token.user_id],
  );

  return json(200, { success: true, status: 'verified' });
}

export default async (req: Request, _context: Context) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers });
  }

  if (req.method !== 'POST') {
    return json(405, { error: 'Method not allowed' });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const action = typeof body.action === 'string' ? body.action : 'signup';

    if (action === 'signup' || action === 'resend') {
      return await createOrResendOtp(body);
    }

    if (action === 'verify') {
      return await verifyOtp(body);
    }

    return json(400, { error: `Unsupported account action: ${action}` });
  } catch (err: any) {
    console.error('Account function failed:', err.message, err.stack);
    return json(500, { error: 'Account request failed' });
  }
};
