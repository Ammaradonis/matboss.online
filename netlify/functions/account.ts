import type { Context } from '@netlify/functions';
import { createHash, timingSafeEqual } from 'crypto';
import * as nodemailer from 'nodemailer';
import pool from './db';
import { hashPassword, verifyPassword } from './lib/password';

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

function readEnv(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

function readBooleanEnv(name: string, fallback: boolean): boolean {
  const value = readEnv(name);
  if (!value) return fallback;
  return ['1', 'true', 'yes', 'on'].includes(value.toLowerCase());
}

function readPositiveIntegerEnv(name: string, fallback: number): number {
  const parsed = Number.parseInt(readEnv(name) || '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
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

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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

function getSmtpConfig(): {
  host: string;
  port: number;
  secure: boolean;
  requireTls: boolean;
  user: string;
  pass: string;
  from: string;
  authMethod: string;
} | null {
  const host = readEnv('SMTP_HOST') || readEnv('POSTAL_SMTP_HOST') || readEnv('MAIL_HOST');
  const user = readEnv('SMTP_USER') || readEnv('POSTAL_SMTP_USER') || readEnv('MAIL_USER');
  const pass = process.env.SMTP_PASS || process.env.POSTAL_SMTP_PASS || process.env.MAIL_PASS;
  if (!host || !user || !pass) return null;

  const port = readPositiveIntegerEnv('SMTP_PORT', 587);
  const secure = readBooleanEnv('SMTP_SECURE', port === 465);
  const requireTls = readBooleanEnv('SMTP_REQUIRE_TLS', !secure);

  return {
    host,
    port,
    secure,
    requireTls,
    user,
    pass,
    from: readEnv('SMTP_FROM') || 'MatBoss <info@matboss.online>',
    authMethod: readEnv('SMTP_AUTH_METHOD') || 'PLAIN',
  };
}

type OtpDeliveryResult =
  | { ok: true; provider: 'resend' | 'smtp' | 'webhook' }
  | { ok: false; reason: string };

function buildOtpEmailContent(payload: {
  ownerName: string;
  schoolName: string;
  code: string;
}): { text: string; html: string } {
  const ownerNameHtml = escapeHtml(payload.ownerName || 'there');
  const schoolNameHtml = escapeHtml(payload.schoolName);
  const codeHtml = escapeHtml(payload.code);

  const text = [
    `Hi ${payload.ownerName || 'there'},`,
    '',
    `Your MatBoss verification code for ${payload.schoolName} is ${payload.code}.`,
    'This code expires in 30 minutes.',
    '',
    'MatBoss',
  ].join('\n');

  const html = `
    <div style="font-family:Arial,sans-serif;background:#0b0b0f;color:#f8fafc;padding:32px">
      <div style="max-width:560px;margin:0 auto;background:#15151c;border:1px solid #2b2b35;padding:28px">
        <p style="margin:0 0 16px;color:#cbd5e1">Hi ${ownerNameHtml},</p>
        <h1 style="margin:0 0 18px;font-size:24px;line-height:1.25;color:#ffffff">Verify your MatBoss account</h1>
        <p style="margin:0 0 20px;color:#cbd5e1">Use this code to verify ${schoolNameHtml}:</p>
        <p style="margin:0 0 20px;font-size:32px;letter-spacing:8px;font-weight:700;color:#ffffff">${codeHtml}</p>
        <p style="margin:0;color:#94a3b8">This code expires in 30 minutes.</p>
      </div>
    </div>
  `;

  return { text, html };
}

// Resend HTTPS API. Used as the preferred path because the Postal VPS sits on
// DigitalOcean, which blocks outbound port 25 by default — so Postal queues
// messages but cannot relay them to recipient MXes. Resend is HTTPS-only and
// is unaffected by that block. Falls through to SMTP if the key is missing.
async function sendOtpViaResend(payload: {
  email: string;
  ownerName: string;
  schoolName: string;
  code: string;
}): Promise<boolean> {
  const apiKey = readEnv('RESEND_API_KEY');
  if (!apiKey) return false;

  const from = readEnv('RESEND_FROM') || readEnv('SMTP_FROM') || 'MatBoss <info@matboss.online>';
  const { text, html } = buildOtpEmailContent(payload);

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [payload.email],
      subject: 'Your MatBoss verification code',
      text,
      html,
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Resend ${res.status}: ${body.slice(0, 300)}`);
  }

  return true;
}

async function sendOtpViaSmtp(payload: {
  email: string;
  ownerName: string;
  schoolName: string;
  code: string;
}): Promise<boolean> {
  const config = getSmtpConfig();
  if (!config) return false;

  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    requireTLS: config.requireTls,
    auth: {
      user: config.user,
      pass: config.pass,
    },
    authMethod: config.authMethod,
    connectionTimeout: readPositiveIntegerEnv('SMTP_CONNECTION_TIMEOUT_MS', 10000),
    greetingTimeout: readPositiveIntegerEnv('SMTP_GREETING_TIMEOUT_MS', 10000),
    socketTimeout: readPositiveIntegerEnv('SMTP_SOCKET_TIMEOUT_MS', 15000),
  });

  const { text, html } = buildOtpEmailContent(payload);

  const result = await transporter.sendMail({
    from: config.from,
    to: payload.email,
    subject: 'Your MatBoss verification code',
    text,
    html,
  });

  console.log('[smtp] postal accepted', JSON.stringify({
    messageId: result.messageId,
    response: result.response,
    accepted: result.accepted,
    rejected: result.rejected,
  }));

  return true;
}

async function sendOtpEmail(payload: {
  email: string;
  ownerName: string;
  schoolName: string;
  code: string;
}): Promise<OtpDeliveryResult> {
  let lastFailure: string | null = null;

  // Resend (HTTPS) is preferred over Postal SMTP because the Postal VPS is on
  // DigitalOcean which blocks outbound port 25 by default. Postal will accept
  // the SMTP submission with 250 OK but cannot relay it to recipient MXes,
  // producing the symptom: "Verification code sent" UI but no email arrives.
  try {
    if (await sendOtpViaResend(payload)) {
      return { ok: true, provider: 'resend' };
    }
  } catch (err: any) {
    lastFailure = err?.message || 'Resend delivery failed';
    console.error('OTP Resend delivery failed:', lastFailure, err?.stack);
  }

  try {
    if (await sendOtpViaSmtp(payload)) {
      return { ok: true, provider: 'smtp' };
    }
  } catch (err: any) {
    lastFailure = err?.message || 'SMTP delivery failed';
    console.error('OTP SMTP delivery failed:', lastFailure, err?.stack);
  }

  const url = process.env.OTP_EMAIL_WEBHOOK;
  if (!url) {
    return {
      ok: false,
      reason: lastFailure || 'No Resend, SMTP, or OTP email webhook configuration is available',
    };
  }

  try {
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
      const body = await res.text();
      console.error(`OTP email webhook returned ${res.status}: ${body}`);
      return {
        ok: false,
        reason: `OTP email webhook returned ${res.status}`,
      };
    }

    return { ok: true, provider: 'webhook' };
  } catch (err: any) {
    console.error('OTP email webhook failed:', err?.message, err?.stack);
    return {
      ok: false,
      reason: err?.message || lastFailure || 'OTP email webhook failed',
    };
  }
}

interface CheckoutAccount {
  user_id: string;
  email_verified_at: string | null;
  status: string;
  password_hash: string | null;
}

async function createOrResendOtp(body: any, action: 'signup' | 'resend'): Promise<Response> {
  const email = normalizeEmail(body.email);
  const ownerName = typeof body.owner_name === 'string' ? body.owner_name.trim() : '';
  const schoolName = typeof body.school_name === 'string' ? body.school_name.trim() : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!email || !ownerName || !schoolName) {
    return json(400, { error: 'Missing account details' });
  }

  if (action === 'signup' && password.length < 8) {
    return json(400, { error: 'Password must be at least 8 characters' });
  }

  if (!hasDatabaseConfig()) {
    return json(500, { error: 'Database is required for account verification' });
  }

  await ensureAccountTables();

  let account: CheckoutAccount | undefined;
  if (action === 'signup') {
    // The unique email constraint also protects simultaneous signup attempts.
    // A conflict must never change an existing account's credentials or profile.
    const created = await pool.query<CheckoutAccount>(
      `
        INSERT INTO users (email, owner_name, phone, status, password_hash, updated_at)
        VALUES ($1, $2, $3, 'pending_verification', $4, NOW())
        ON CONFLICT (email) DO NOTHING
        RETURNING user_id, email_verified_at, status, password_hash
      `,
      [email, ownerName, phone, hashPassword(password)],
    );
    account = created.rows[0];
  }

  if (!account) {
    const existing = await pool.query<CheckoutAccount>(
      'SELECT user_id, email_verified_at, status, password_hash FROM users WHERE email = $1',
      [email],
    );
    account = existing.rows[0];

    // Resends and repeat signups must prove ownership before granting checkout
    // access or issuing another code. Password changes belong to the auth flow.
    if (!account || !password || !verifyPassword(password, account.password_hash)) {
      return json(401, {
        error: 'Unable to continue. If you already have an account, enter its current password.',
      });
    }
  }

  if (account.email_verified_at) {
    return json(200, {
      success: true,
      status: 'verified',
      duplicate: true,
      message: 'Email is already verified.',
    });
  }

  const code = createOtp();
  const tokenHash = hashOtp(code);
  await pool.query(
    `
      INSERT INTO otp_tokens (user_id, email, token_hash, expires_at)
      VALUES ($1, $2, $3, NOW() + INTERVAL '30 minutes')
    `,
    [account.user_id, email, tokenHash],
  );

  const delivery = await sendOtpEmail({ email, ownerName, schoolName, code });
  if (!delivery.ok) {
    await pool.query(
      `
        UPDATE users
        SET status = 'email_delivery_failed',
          updated_at = NOW()
        WHERE user_id = $1
          AND email_verified_at IS NULL
      `,
      [account.user_id],
    );
    await pool.query(
      `
        UPDATE otp_tokens
        SET consumed_at = NOW()
        WHERE user_id = $1
          AND token_hash = $2
          AND consumed_at IS NULL
      `,
      [account.user_id, tokenHash],
    );
    console.error('OTP delivery unavailable; checkout allowed with deferred email verification:', delivery.reason);

    return json(200, {
      success: true,
      status: 'email_delivery_failed',
      emailSent: false,
      verificationRequired: false,
      paymentAllowed: true,
      warning: 'Account setup is saved, but the verification email could not be sent. You can continue to secure payment.',
    });
  }

  return json(200, {
    success: true,
    status: 'pending_verification',
    emailSent: true,
    emailProvider: delivery.provider,
    verificationRequired: true,
    paymentAllowed: false,
    expiresInMinutes: 30,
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
      return await createOrResendOtp(body, action);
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
