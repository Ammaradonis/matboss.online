import type { Context } from '@netlify/functions';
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

async function ensureOnboardingTable(): Promise<void> {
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
}

function isAuthorized(password: unknown): boolean {
  const expected = process.env.PASSWORD?.trim();
  if (!expected) return false;
  return typeof password === 'string' && password === expected;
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

    if (!process.env.PASSWORD?.trim()) {
      return json(500, { error: 'PASSWORD is not configured' });
    }

    if (!isAuthorized(body.password)) {
      return json(401, { error: 'Invalid password' });
    }

    if (!hasDatabaseConfig()) {
      return json(200, {
        success: true,
        submissions: [],
        persisted: false,
        reason: 'Database is not configured',
      });
    }

    await ensureOnboardingTable();

    const result = await pool.query(`
      SELECT
        email,
        active_stage,
        onboarding_data,
        intelligence,
        completed_at,
        first_report_sent_at,
        created_at,
        updated_at
      FROM onboarding_sessions
      WHERE completed_at IS NOT NULL
      ORDER BY completed_at DESC, updated_at DESC
    `);

    return json(200, {
      success: true,
      persisted: true,
      submissions: result.rows,
    });
  } catch (err: any) {
    console.error('Admin onboarding fetch failed:', err.message, err.stack);
    return json(500, { error: 'Admin onboarding request failed' });
  }
};
