import type { Context } from '@netlify/functions';
import pool from './db';

const headers = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
};

const COMPLETE_WEBHOOK_URL = process.env.ONBOARDING_COMPLETE_WEBHOOK;
const FIRST_REPORT_WEBHOOK_URL = process.env.FIRST_RECOVERY_REPORT_WEBHOOK;

function hasDatabaseConfig(): boolean {
  return Boolean(
    process.env.DATABASE_URL
    || process.env.DB_HOST
    || process.env.DB_NAME
    || process.env.DB_USER
    || process.env.DB_PASSWORD,
  );
}

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), { status, headers });
}

function normalizeEmail(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function hasSuccessfulPayment(body: any): boolean {
  return body?.data?.paymentStatus === 'success';
}

function requireSuccessfulPayment(body: any): Response | null {
  if (hasSuccessfulPayment(body)) return null;

  return json(403, {
    error: 'Onboarding is only available after a successful payment.',
  });
}

async function ensureOnboardingTables(): Promise<void> {
  if (!hasDatabaseConfig()) return;

  await pool.query('CREATE EXTENSION IF NOT EXISTS pgcrypto');

  await pool.query(`
    CREATE TABLE IF NOT EXISTS onboarding_sessions (
      onboarding_session_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      email TEXT UNIQUE NOT NULL,
      active_stage TEXT NOT NULL DEFAULT 'profile',
      onboarding_data JSONB NOT NULL DEFAULT '{}'::jsonb,
      intelligence JSONB NOT NULL DEFAULT '{}'::jsonb,
      completed_at TIMESTAMPTZ,
      first_report_sent_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS audit_log (
      audit_log_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID,
      school_id UUID,
      event_type TEXT NOT NULL,
      event_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}

async function forwardWebhook(url: string | undefined, payload: Record<string, unknown>): Promise<void> {
  if (!url) return;

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      console.error(`Onboarding webhook returned ${res.status}: ${await res.text()}`);
    }
  } catch (err: any) {
    console.error('Onboarding webhook forward failed:', err.message);
  }
}

async function saveSnapshot(body: any): Promise<Response> {
  const paymentError = requireSuccessfulPayment(body);
  if (paymentError) return paymentError;

  const email = normalizeEmail(body.email ?? body.data?.profile?.email);
  if (!email) {
    return json(400, { error: 'Missing owner email' });
  }

  if (!hasDatabaseConfig()) {
    return json(200, { success: true, persisted: false, reason: 'Database is not configured' });
  }

  await ensureOnboardingTables();
  await pool.query(
    `
      INSERT INTO onboarding_sessions (email, active_stage, onboarding_data, intelligence, updated_at)
      VALUES ($1, $2, $3::jsonb, $4::jsonb, NOW())
      ON CONFLICT (email)
      DO UPDATE SET
        active_stage = EXCLUDED.active_stage,
        onboarding_data = EXCLUDED.onboarding_data,
        intelligence = EXCLUDED.intelligence,
        updated_at = NOW()
    `,
    [
      email,
      body.activeStage || body.data?.activeStage || 'profile',
      JSON.stringify(body.data ?? {}),
      JSON.stringify(body.intelligence ?? {}),
    ],
  );

  return json(200, { success: true, persisted: true });
}

async function completeOnboarding(body: any): Promise<Response> {
  const paymentError = requireSuccessfulPayment(body);
  if (paymentError) return paymentError;

  const email = normalizeEmail(body.email ?? body.data?.profile?.email);
  if (!email) {
    return json(400, { error: 'Missing owner email' });
  }

  const completedAt = body.data?.completedAt || new Date().toISOString();

  if (hasDatabaseConfig()) {
    await ensureOnboardingTables();
    await pool.query(
      `
        INSERT INTO onboarding_sessions (email, active_stage, onboarding_data, intelligence, completed_at, updated_at)
        VALUES ($1, 'success', $2::jsonb, $3::jsonb, $4::timestamptz, NOW())
        ON CONFLICT (email)
        DO UPDATE SET
          active_stage = 'success',
          onboarding_data = EXCLUDED.onboarding_data,
          intelligence = EXCLUDED.intelligence,
          completed_at = COALESCE(onboarding_sessions.completed_at, EXCLUDED.completed_at),
          updated_at = NOW()
      `,
      [
        email,
        JSON.stringify(body.data ?? {}),
        JSON.stringify(body.intelligence ?? {}),
        completedAt,
      ],
    );

    await pool.query(
      `
        INSERT INTO audit_log (event_type, event_payload)
        SELECT 'ONBOARDING_COMPLETE', $1::jsonb
        WHERE NOT EXISTS (
          SELECT 1
          FROM audit_log
          WHERE event_type = 'ONBOARDING_COMPLETE'
            AND event_payload->>'email' = $2
        )
      `,
      [JSON.stringify({ email, completedAt, data: body.data ?? {}, intelligence: body.intelligence ?? {} }), email],
    );
  }

  await forwardWebhook(COMPLETE_WEBHOOK_URL, {
    email,
    completedAt,
    data: body.data ?? {},
    intelligence: body.intelligence ?? {},
  });

  return json(200, { success: true, completedAt, persisted: hasDatabaseConfig() });
}

async function sendFirstReport(body: any): Promise<Response> {
  const paymentError = requireSuccessfulPayment(body);
  if (paymentError) return paymentError;

  const email = normalizeEmail(body.email ?? body.data?.profile?.email);
  const sentAt = new Date().toISOString();
  const report = typeof body.report === 'string' ? body.report : '';

  if (!email) {
    return json(400, { error: 'Missing owner email' });
  }

  if (hasDatabaseConfig()) {
    await ensureOnboardingTables();
    await pool.query(
      `
        INSERT INTO onboarding_sessions (email, active_stage, onboarding_data, intelligence, first_report_sent_at, updated_at)
        VALUES ($1, $2, $3::jsonb, $4::jsonb, $5::timestamptz, NOW())
        ON CONFLICT (email)
        DO UPDATE SET
          onboarding_data = EXCLUDED.onboarding_data,
          intelligence = EXCLUDED.intelligence,
          first_report_sent_at = COALESCE(onboarding_sessions.first_report_sent_at, EXCLUDED.first_report_sent_at),
          updated_at = NOW()
      `,
      [
        email,
        body.data?.activeStage || 'dashboard',
        JSON.stringify(body.data ?? {}),
        JSON.stringify(body.intelligence ?? {}),
        sentAt,
      ],
    );

    await pool.query(
      `
        INSERT INTO audit_log (event_type, event_payload)
        VALUES ('FIRST_RECOVERY_REPORT_SENT', $1::jsonb)
      `,
      [JSON.stringify({ email, phone: body.phone || '', sentAt, report })],
    );
  }

  await forwardWebhook(FIRST_REPORT_WEBHOOK_URL, {
    email,
    phone: body.phone || '',
    sentAt,
    report,
    data: body.data ?? {},
    intelligence: body.intelligence ?? {},
  });

  return json(200, { success: true, sentAt, report, persisted: hasDatabaseConfig() });
}

async function getStatus(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const email = normalizeEmail(url.searchParams.get('email'));
  if (!email) {
    return json(400, { error: 'Missing email query parameter' });
  }

  if (!hasDatabaseConfig()) {
    return json(200, { success: true, persisted: false, status: null });
  }

  await ensureOnboardingTables();
  const result = await pool.query(
    `
      SELECT active_stage, onboarding_data, intelligence, completed_at, first_report_sent_at, updated_at
      FROM onboarding_sessions
      WHERE email = $1
      LIMIT 1
    `,
    [email],
  );

  return json(200, {
    success: true,
    persisted: true,
    status: result.rows[0] ?? null,
  });
}

export default async (req: Request, _context: Context) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers });
  }

  try {
    if (req.method === 'GET') {
      return await getStatus(req);
    }

    if (req.method !== 'POST') {
      return json(405, { error: 'Method not allowed' });
    }

    const body = await req.json().catch(() => ({}));
    const action = typeof body.action === 'string' ? body.action : 'save';

    if (action === 'save') {
      return await saveSnapshot(body);
    }

    if (action === 'complete') {
      return await completeOnboarding(body);
    }

    if (action === 'first-recovery-report') {
      return await sendFirstReport(body);
    }

    return json(400, { error: `Unsupported onboarding action: ${action}` });
  } catch (err: any) {
    console.error('Onboarding function failed:', err.message, err.stack);
    return json(500, { error: 'Onboarding request failed' });
  }
};
