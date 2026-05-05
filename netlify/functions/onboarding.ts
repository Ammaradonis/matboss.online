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

let tablesEnsuredPromise: Promise<void> | null = null;

async function ensureOnboardingTables(): Promise<void> {
  if (!hasDatabaseConfig()) return;
  // Cache across invocations within the same function instance so we don't
  // re-issue ~22 CREATE TABLE IF NOT EXISTS statements on every request.
  if (tablesEnsuredPromise) return tablesEnsuredPromise;
  tablesEnsuredPromise = (async () => {
    await runEnsureOnboardingTables();
  })().catch((err) => {
    // Reset on failure so the next request can retry, instead of caching a
    // permanent failure for the lifetime of the function instance.
    tablesEnsuredPromise = null;
    throw err;
  });
  return tablesEnsuredPromise;
}

async function runEnsureOnboardingTables(): Promise<void> {
  await pool.query('CREATE EXTENSION IF NOT EXISTS pgcrypto');

  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      email TEXT UNIQUE NOT NULL,
      owner_name TEXT NOT NULL,
      phone TEXT,
      status TEXT NOT NULL DEFAULT 'pending_onboarding',
      email_verified_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT');

  await pool.query(`
    CREATE TABLE IF NOT EXISTS subscriptions (
      subscription_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID REFERENCES users(user_id) ON DELETE SET NULL,
      stripe_customer_id TEXT,
      stripe_subscription_id TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      plan_name TEXT NOT NULL DEFAULT 'MatBoss Enrollment Engine',
      current_period_end TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS schools (
      school_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID REFERENCES users(user_id) ON DELETE SET NULL,
      school_name TEXT NOT NULL,
      website_url TEXT,
      address TEXT,
      phone TEXT,
      timezone TEXT NOT NULL DEFAULT 'America/Los_Angeles',
      discipline TEXT,
      current_software TEXT,
      current_students INTEGER,
      monthly_trial_volume INTEGER,
      no_show_rate_estimate NUMERIC(5,2),
      estimated_student_value_cents INTEGER,
      owner_goal TEXT,
      owner_goal_target INTEGER,
      follow_up_style TEXT,
      profile_status TEXT NOT NULL DEFAULT 'incomplete',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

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
    CREATE TABLE IF NOT EXISTS lead_diagnostics (
      diagnostic_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      anonymous_session_id TEXT,
      user_id UUID REFERENCES users(user_id) ON DELETE SET NULL,
      school_id UUID REFERENCES schools(school_id) ON DELETE SET NULL,
      school_name_input TEXT,
      monthly_trial_volume INTEGER,
      show_rate_estimate NUMERIC(5,2),
      no_show_rate_estimate NUMERIC(5,2),
      estimated_student_value_cents INTEGER,
      estimated_leakage_cents INTEGER,
      estimated_recovery_low_cents INTEGER,
      estimated_recovery_high_cents INTEGER,
      selected_cta TEXT,
      converted_to_signup_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS onboarding_intelligence (
      onboarding_intelligence_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID REFERENCES users(user_id) ON DELETE SET NULL,
      school_id UUID REFERENCES schools(school_id) ON DELETE CASCADE,
      selected_playbook TEXT,
      owner_persona TEXT,
      follow_up_style_preference TEXT,
      complexity_score INTEGER,
      activation_risk_score INTEGER,
      integration_risk_score INTEGER,
      data_confidence_score INTEGER,
      enrollment_discipline_score INTEGER,
      recovery_pulse_low_cents INTEGER,
      recovery_pulse_high_cents INTEGER,
      estimated_time_to_first_recovered_opportunity_days NUMERIC(5,2),
      recommended_next_action TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS onboarding_routes (
      onboarding_route_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID REFERENCES users(user_id) ON DELETE SET NULL,
      school_id UUID REFERENCES schools(school_id) ON DELETE CASCADE,
      recommended_playbook TEXT,
      recommended_integration_path TEXT,
      route_reason TEXT,
      steps_skipped_json JSONB NOT NULL DEFAULT '[]'::jsonb,
      steps_expanded_json JSONB NOT NULL DEFAULT '[]'::jsonb,
      accepted_by_owner BOOLEAN NOT NULL DEFAULT FALSE,
      overridden_by_owner BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS website_scans (
      website_scan_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      school_id UUID REFERENCES schools(school_id) ON DELETE CASCADE,
      website_url TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      detected_phone TEXT,
      detected_address TEXT,
      detected_disciplines_json JSONB NOT NULL DEFAULT '[]'::jsonb,
      detected_booking_provider TEXT,
      detected_provider_confidence INTEGER,
      detected_widgets_json JSONB NOT NULL DEFAULT '[]'::jsonb,
      raw_findings_summary TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS integrations (
      integration_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      school_id UUID REFERENCES schools(school_id) ON DELETE CASCADE,
      provider TEXT NOT NULL,
      integration_path TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'not_started',
      encrypted_credentials TEXT,
      parser_confidence INTEGER,
      last_tested_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS sync_logs (
      sync_log_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      integration_id UUID REFERENCES integrations(integration_id) ON DELETE CASCADE,
      status TEXT NOT NULL,
      records_seen INTEGER NOT NULL DEFAULT 0,
      records_imported INTEGER NOT NULL DEFAULT 0,
      error_message TEXT,
      started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      completed_at TIMESTAMPTZ
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS workflows (
      workflow_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      school_id UUID REFERENCES schools(school_id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft',
      preset_name TEXT,
      quiet_hours_start TIME,
      quiet_hours_end TIME,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS workflow_steps (
      workflow_step_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      workflow_id UUID REFERENCES workflows(workflow_id) ON DELETE CASCADE,
      step_order INTEGER NOT NULL,
      trigger_name TEXT NOT NULL,
      channel TEXT NOT NULL,
      delay_minutes INTEGER NOT NULL DEFAULT 0,
      body_template TEXT,
      creates_staff_action BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS workflow_simulations (
      workflow_simulation_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      workflow_id UUID REFERENCES workflows(workflow_id) ON DELETE SET NULL,
      school_id UUID REFERENCES schools(school_id) ON DELETE CASCADE,
      simulation_type TEXT NOT NULL DEFAULT 'ghost_trial',
      status TEXT NOT NULL DEFAULT 'complete',
      events_json JSONB NOT NULL DEFAULT '[]'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS shadow_simulations (
      shadow_simulation_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      school_id UUID REFERENCES schools(school_id) ON DELETE CASCADE,
      integration_id UUID REFERENCES integrations(integration_id) ON DELETE SET NULL,
      lookback_days INTEGER NOT NULL DEFAULT 30,
      status TEXT NOT NULL DEFAULT 'complete',
      summary_json JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS trial_config (
      trial_config_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      school_id UUID REFERENCES schools(school_id) ON DELETE CASCADE,
      trial_duration_days INTEGER NOT NULL DEFAULT 7,
      reminder_offsets_json JSONB NOT NULL DEFAULT '[1440,180,30]'::jsonb,
      no_show_recovery_delay_minutes INTEGER NOT NULL DEFAULT 15,
      second_attempt_delay_hours INTEGER NOT NULL DEFAULT 4,
      no_show_detection_method TEXT NOT NULL DEFAULT 'staff_marked',
      quiet_hours_start TIME NOT NULL DEFAULT '20:00',
      quiet_hours_end TIME NOT NULL DEFAULT '08:00',
      human_escalation_enabled BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS data_quality_snapshots (
      data_quality_snapshot_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      school_id UUID REFERENCES schools(school_id) ON DELETE CASCADE,
      integration_id UUID REFERENCES integrations(integration_id) ON DELETE SET NULL,
      data_confidence_score INTEGER NOT NULL,
      percent_with_phone NUMERIC(5,2),
      percent_with_email NUMERIC(5,2),
      percent_with_class_time NUMERIC(5,2),
      percent_with_attendance_status NUMERIC(5,2),
      percent_duplicate NUMERIC(5,2),
      highest_impact_fix TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS benchmark_snapshots (
      benchmark_snapshot_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      school_id UUID REFERENCES schools(school_id) ON DELETE CASCADE,
      cohort_key TEXT NOT NULL,
      cohort_size INTEGER NOT NULL,
      region TEXT NOT NULL DEFAULT 'San Diego',
      discipline TEXT,
      trial_volume_band TEXT,
      software_provider TEXT,
      benchmark_show_rate NUMERIC(5,2),
      benchmark_no_show_rebooking_rate NUMERIC(5,2),
      benchmark_contact_speed_minutes INTEGER,
      display_allowed BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS first_win_events (
      first_win_event_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      school_id UUID REFERENCES schools(school_id) ON DELETE CASCADE,
      user_id UUID REFERENCES users(user_id) ON DELETE SET NULL,
      event_type TEXT NOT NULL,
      description TEXT NOT NULL,
      estimated_opportunity_cents INTEGER,
      owner_notified_at TIMESTAMPTZ,
      acknowledged_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS activation_sentry_events (
      activation_sentry_event_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      school_id UUID REFERENCES schools(school_id) ON DELETE CASCADE,
      state TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'attention',
      detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      resolved_at TIMESTAMPTZ,
      recommended_fix TEXT NOT NULL,
      owner_flow_started_at TIMESTAMPTZ,
      internal_alert_sent_at TIMESTAMPTZ,
      metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS autofix_flows (
      autofix_flow_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      school_id UUID REFERENCES schools(school_id) ON DELETE CASCADE,
      activation_sentry_event_id UUID REFERENCES activation_sentry_events(activation_sentry_event_id) ON DELETE SET NULL,
      flow_type TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      recommended_fix TEXT NOT NULL,
      alternate_path TEXT,
      started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      completed_at TIMESTAMPTZ,
      dismissed_at TIMESTAMPTZ,
      result_metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS momentum_messages (
      momentum_message_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      school_id UUID REFERENCES schools(school_id) ON DELETE CASCADE,
      user_id UUID REFERENCES users(user_id) ON DELETE SET NULL,
      message_day INTEGER NOT NULL,
      message_type TEXT NOT NULL,
      subject TEXT NOT NULL,
      body TEXT NOT NULL,
      recommended_action TEXT,
      sent_at TIMESTAMPTZ,
      opened_at TIMESTAMPTZ,
      clicked_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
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

  await pool.query('CREATE INDEX IF NOT EXISTS idx_onboarding_sessions_email ON onboarding_sessions (email)');
  await pool.query('CREATE INDEX IF NOT EXISTS idx_schools_user_id ON schools (user_id)');
  await pool.query('CREATE INDEX IF NOT EXISTS idx_integrations_school_id ON integrations (school_id)');
  await pool.query('CREATE INDEX IF NOT EXISTS idx_audit_log_event_type ON audit_log (event_type, created_at DESC)');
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

function toInt(value: unknown, fallback = 0): number {
  const parsed = Number.parseInt(String(value ?? '').replace(/[$,%]/g, ''), 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function toPercent(value: unknown, fallback = 0): number {
  const parsed = Number.parseFloat(String(value ?? '').replace('%', ''));
  if (!Number.isFinite(parsed)) return fallback;
  return parsed > 1 ? parsed / 100 : parsed;
}

function dollarsToCents(value: unknown, fallbackDollars = 0): number {
  const parsed = Number.parseFloat(String(value ?? '').replace(/[$,]/g, ''));
  return Math.round((Number.isFinite(parsed) ? parsed : fallbackDollars) * 100);
}

function mapStageStatus(stage: string | undefined): string {
  if (stage === 'success') return 'active';
  if (stage === 'dashboard') return 'trial_configured';
  if (stage === 'automation') return 'automation_configuring';
  if (stage === 'integration') return 'integration_configuring';
  return 'pending_onboarding';
}

async function upsertUser(email: string, data: any): Promise<string> {
  const profile = data?.profile ?? {};
  const result = await pool.query(
    `
      INSERT INTO users (email, owner_name, phone, status, email_verified_at, updated_at)
      VALUES ($1, $2, $3, $4, NOW(), NOW())
      ON CONFLICT (email)
      DO UPDATE SET
        owner_name = EXCLUDED.owner_name,
        phone = EXCLUDED.phone,
        status = EXCLUDED.status,
        email_verified_at = COALESCE(users.email_verified_at, EXCLUDED.email_verified_at),
        updated_at = NOW()
      RETURNING user_id
    `,
    [
      email,
      profile.ownerName || 'MatBoss Owner',
      profile.phone || '',
      mapStageStatus(data?.activeStage),
    ],
  );

  return result.rows[0].user_id;
}

async function upsertSubscription(userId: string, data: any): Promise<void> {
  const existing = await pool.query(
    'SELECT subscription_id FROM subscriptions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1',
    [userId],
  );

  if (existing.rows[0]?.subscription_id) {
    await pool.query(
      `
        UPDATE subscriptions
        SET status = $2, updated_at = NOW()
        WHERE subscription_id = $1
      `,
      [existing.rows[0].subscription_id, data?.paymentStatus === 'success' ? 'active' : 'pending'],
    );
    return;
  }

  await pool.query(
    `
      INSERT INTO subscriptions (user_id, status, plan_name)
      VALUES ($1, $2, 'MatBoss Enrollment Engine')
    `,
    [userId, data?.paymentStatus === 'success' ? 'active' : 'pending'],
  );
}

async function upsertSchool(userId: string, data: any): Promise<string> {
  const profile = data?.profile ?? {};
  const existing = await pool.query(
    'SELECT school_id FROM schools WHERE user_id = $1 ORDER BY updated_at DESC LIMIT 1',
    [userId],
  );
  const values = [
    userId,
    profile.schoolName || 'Unnamed School',
    profile.website || '',
    profile.address || '',
    profile.phone || '',
    profile.timezone || 'America/Los_Angeles',
    profile.discipline || '',
    profile.currentSoftware || '',
    toInt(profile.currentStudents, 0),
    toInt(profile.monthlyTrialVolume, 0),
    toPercent(profile.noShowRate, 0),
    dollarsToCents(profile.studentValue, 0),
    profile.ownerGoal || '',
    toInt(profile.goalTarget, 0),
    profile.followUpStyle || 'precise',
    data?.activeStage === 'success' ? 'complete' : 'incomplete',
  ];

  if (existing.rows[0]?.school_id) {
    await pool.query(
      `
        UPDATE schools
        SET
          school_name = $2,
          website_url = $3,
          address = $4,
          phone = $5,
          timezone = $6,
          discipline = $7,
          current_software = $8,
          current_students = $9,
          monthly_trial_volume = $10,
          no_show_rate_estimate = $11,
          estimated_student_value_cents = $12,
          owner_goal = $13,
          owner_goal_target = $14,
          follow_up_style = $15,
          profile_status = $16,
          updated_at = NOW()
        WHERE school_id = $17
      `,
      [...values, existing.rows[0].school_id],
    );
    return existing.rows[0].school_id;
  }

  const result = await pool.query(
    `
      INSERT INTO schools (
        user_id, school_name, website_url, address, phone, timezone, discipline, current_software,
        current_students, monthly_trial_volume, no_show_rate_estimate, estimated_student_value_cents,
        owner_goal, owner_goal_target, follow_up_style, profile_status
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
      RETURNING school_id
    `,
    values,
  );

  return result.rows[0].school_id;
}

async function upsertIntelligence(userId: string, schoolId: string, data: any, intelligence: any): Promise<void> {
  const existing = await pool.query(
    'SELECT onboarding_intelligence_id FROM onboarding_intelligence WHERE school_id = $1 ORDER BY updated_at DESC LIMIT 1',
    [schoolId],
  );
  const values = [
    userId,
    schoolId,
    data?.selectedPlaybook || intelligence?.recommendedPlaybook || '',
    data?.selectedPersona || '',
    data?.profile?.followUpStyle || '',
    toInt(intelligence?.complexityScore, 0),
    toInt(intelligence?.integrationRiskScore, 0),
    toInt(intelligence?.integrationRiskScore, 0),
    toInt(intelligence?.dataConfidenceScore, 0),
    toInt(intelligence?.enrollmentDisciplineScore, 0),
    toInt(intelligence?.recoveryPulseLowCents, 0),
    toInt(intelligence?.recoveryPulseHighCents, 0),
    Number.parseFloat(String(intelligence?.estimatedTimeToFirstRecoveredOpportunityDays ?? '0')),
    intelligence?.recommendedNextAction || '',
  ];

  if (existing.rows[0]?.onboarding_intelligence_id) {
    await pool.query(
      `
        UPDATE onboarding_intelligence
        SET
          user_id = $1,
          selected_playbook = $3,
          owner_persona = $4,
          follow_up_style_preference = $5,
          complexity_score = $6,
          activation_risk_score = $7,
          integration_risk_score = $8,
          data_confidence_score = $9,
          enrollment_discipline_score = $10,
          recovery_pulse_low_cents = $11,
          recovery_pulse_high_cents = $12,
          estimated_time_to_first_recovered_opportunity_days = $13,
          recommended_next_action = $14,
          updated_at = NOW()
        WHERE onboarding_intelligence_id = $15
      `,
      [...values, existing.rows[0].onboarding_intelligence_id],
    );
    return;
  }

  await pool.query(
    `
      INSERT INTO onboarding_intelligence (
        user_id, school_id, selected_playbook, owner_persona, follow_up_style_preference,
        complexity_score, activation_risk_score, integration_risk_score, data_confidence_score,
        enrollment_discipline_score, recovery_pulse_low_cents, recovery_pulse_high_cents,
        estimated_time_to_first_recovered_opportunity_days, recommended_next_action
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
    `,
    values,
  );
}

async function upsertRoute(userId: string, schoolId: string, data: any, intelligence: any): Promise<void> {
  const existing = await pool.query(
    'SELECT onboarding_route_id FROM onboarding_routes WHERE school_id = $1 ORDER BY updated_at DESC LIMIT 1',
    [schoolId],
  );
  const values = [
    userId,
    schoolId,
    intelligence?.recommendedPlaybook || data?.selectedPlaybook || '',
    intelligence?.recommendedIntegrationPath || data?.integration?.selectedPath || '',
    intelligence?.routeReason || '',
    JSON.stringify([]),
    JSON.stringify(data?.selectedPersona === 'admin-overloaded' ? ['field_mapping', 'assisted_setup'] : []),
    data?.integration?.selectedPath === intelligence?.recommendedIntegrationPath,
    data?.integration?.selectedPath !== intelligence?.recommendedIntegrationPath,
  ];

  if (existing.rows[0]?.onboarding_route_id) {
    await pool.query(
      `
        UPDATE onboarding_routes
        SET
          user_id = $1,
          recommended_playbook = $3,
          recommended_integration_path = $4,
          route_reason = $5,
          steps_skipped_json = $6::jsonb,
          steps_expanded_json = $7::jsonb,
          accepted_by_owner = $8,
          overridden_by_owner = $9,
          updated_at = NOW()
        WHERE onboarding_route_id = $10
      `,
      [...values, existing.rows[0].onboarding_route_id],
    );
    return;
  }

  await pool.query(
    `
      INSERT INTO onboarding_routes (
        user_id, school_id, recommended_playbook, recommended_integration_path, route_reason,
        steps_skipped_json, steps_expanded_json, accepted_by_owner, overridden_by_owner
      )
      VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8, $9)
    `,
    values,
  );
}

async function insertWebsiteScan(schoolId: string, data: any): Promise<void> {
  const scan = data?.websiteIntelligence;
  if (!scan || scan.status === 'not-run') return;

  await pool.query(
    `
      INSERT INTO website_scans (
        school_id, website_url, status, detected_phone, detected_address, detected_disciplines_json,
        detected_booking_provider, detected_provider_confidence, detected_widgets_json, raw_findings_summary
      )
      VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9::jsonb, $10)
    `,
    [
      schoolId,
      data?.profile?.website || `https://${String(data?.profile?.schoolName || 'school').toLowerCase().replace(/[^a-z0-9]+/g, '')}.com`,
      scan.status,
      scan.detectedPhone || '',
      scan.detectedAddress || '',
      JSON.stringify([scan.detectedDiscipline || 'martial arts']),
      scan.detectedSoftware || '',
      toInt(scan.confidenceScore, 0),
      JSON.stringify([scan.detectedSoftware || 'website form']),
      scan.findingsSummary || '',
    ],
  );
}

async function upsertIntegration(schoolId: string, data: any): Promise<string> {
  const integration = data?.integration ?? {};
  const existing = await pool.query(
    'SELECT integration_id FROM integrations WHERE school_id = $1 ORDER BY updated_at DESC LIMIT 1',
    [schoolId],
  );
  const values = [
    schoolId,
    integration.provider || data?.profile?.currentSoftware || 'manual',
    integration.selectedPath || 'assisted-setup',
    String(integration.connectionStatus || 'not-started').replace(/-/g, '_'),
    integration.selectedPath === 'direct' ? 'credential-captured-in-provider-oauth' : null,
    toInt(integration.parserConfidence, 0),
    integration.connectionStatus && integration.connectionStatus !== 'not-started' ? new Date().toISOString() : null,
  ];

  if (existing.rows[0]?.integration_id) {
    await pool.query(
      `
        UPDATE integrations
        SET
          provider = $2,
          integration_path = $3,
          status = $4,
          encrypted_credentials = $5,
          parser_confidence = $6,
          last_tested_at = COALESCE($7::timestamptz, integrations.last_tested_at),
          updated_at = NOW()
        WHERE integration_id = $8
      `,
      [...values, existing.rows[0].integration_id],
    );
    return existing.rows[0].integration_id;
  }

  const result = await pool.query(
    `
      INSERT INTO integrations (
        school_id, provider, integration_path, status, encrypted_credentials, parser_confidence, last_tested_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7::timestamptz)
      RETURNING integration_id
    `,
    values,
  );

  return result.rows[0].integration_id;
}

async function persistWorkflow(schoolId: string, data: any): Promise<string> {
  const automation = data?.automation ?? {};
  const trialConfig = data?.trialConfig ?? {};
  const existing = await pool.query(
    'SELECT workflow_id FROM workflows WHERE school_id = $1 AND name = $2 LIMIT 1',
    [schoolId, automation.presetName || 'San Diego Trial Recovery Baseline'],
  );
  const values = [
    schoolId,
    automation.presetName || 'San Diego Trial Recovery Baseline',
    automation.activated ? 'active' : 'draft',
    automation.presetName || 'San Diego Trial Recovery Baseline',
    trialConfig.quietHoursStart || '20:00',
    trialConfig.quietHoursEnd || '08:00',
  ];

  let workflowId = existing.rows[0]?.workflow_id;
  if (workflowId) {
    await pool.query(
      `
        UPDATE workflows
        SET status = $3, preset_name = $4, quiet_hours_start = $5::time, quiet_hours_end = $6::time, updated_at = NOW()
        WHERE workflow_id = $7
      `,
      [...values, workflowId],
    );
  } else {
    const result = await pool.query(
      `
        INSERT INTO workflows (school_id, name, status, preset_name, quiet_hours_start, quiet_hours_end)
        VALUES ($1, $2, $3, $4, $5::time, $6::time)
        RETURNING workflow_id
      `,
      values,
    );
    workflowId = result.rows[0].workflow_id;
  }

  await pool.query('DELETE FROM workflow_steps WHERE workflow_id = $1', [workflowId]);
  const steps = [
    ['trial_booking_confirmation', 'sms', 0, 'Trial booking confirmation'],
    ['trial_24h_reminder', 'sms', 1440, '24-hour reminder'],
    ['trial_3h_reminder', 'sms', 180, '3-hour reminder'],
    ['trial_30m_reminder', 'sms', 30, '30-minute reminder'],
    ['no_show_recovery', 'sms', toInt(trialConfig.noShowRecoveryDelay, 15), automation.selectedCopyVariant || 'No-show recovery message'],
    ['second_no_show_recovery', 'sms', toInt(trialConfig.secondAttemptDelay, 4) * 60, 'Second no-show recovery attempt'],
    ['owner_alert', 'email', 24 * 60, 'Next-day owner alert'],
    ['post_trial_enrollment_followup', 'sms', 60, 'Post-trial enrollment follow-up'],
    ['48h_enrollment_followup', 'sms', 48 * 60, '48-hour enrollment follow-up'],
    ['7d_reactivation', 'email', 7 * 24 * 60, '7-day cold trial reactivation'],
  ];

  for (const [index, step] of steps.entries()) {
    await pool.query(
      `
        INSERT INTO workflow_steps (workflow_id, step_order, trigger_name, channel, delay_minutes, body_template, creates_staff_action)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
      `,
      [workflowId, index + 1, step[0], step[1], step[2], step[3], step[0] === 'owner_alert'],
    );
  }

  return workflowId;
}

async function upsertTrialConfig(schoolId: string, data: any): Promise<void> {
  const config = data?.trialConfig ?? {};
  const existing = await pool.query(
    'SELECT trial_config_id FROM trial_config WHERE school_id = $1 ORDER BY updated_at DESC LIMIT 1',
    [schoolId],
  );
  const offsets = [
    config.reminder24h ? 1440 : null,
    config.reminder3h ? 180 : null,
    config.reminder30m ? 30 : null,
  ].filter((value) => value !== null);
  const values = [
    schoolId,
    toInt(config.trialDurationDays, 7),
    JSON.stringify(offsets),
    toInt(config.noShowRecoveryDelay, 15),
    toInt(config.secondAttemptDelay, 4),
    String(config.noShowDetection || 'staff-marked').replace(/-/g, '_'),
    config.quietHoursStart || '20:00',
    config.quietHoursEnd || '08:00',
    Boolean(config.humanEscalation),
  ];

  if (existing.rows[0]?.trial_config_id) {
    await pool.query(
      `
        UPDATE trial_config
        SET
          trial_duration_days = $2,
          reminder_offsets_json = $3::jsonb,
          no_show_recovery_delay_minutes = $4,
          second_attempt_delay_hours = $5,
          no_show_detection_method = $6,
          quiet_hours_start = $7::time,
          quiet_hours_end = $8::time,
          human_escalation_enabled = $9,
          updated_at = NOW()
        WHERE trial_config_id = $10
      `,
      [...values, existing.rows[0].trial_config_id],
    );
    return;
  }

  await pool.query(
    `
      INSERT INTO trial_config (
        school_id, trial_duration_days, reminder_offsets_json, no_show_recovery_delay_minutes,
        second_attempt_delay_hours, no_show_detection_method, quiet_hours_start, quiet_hours_end,
        human_escalation_enabled
      )
      VALUES ($1, $2, $3::jsonb, $4, $5, $6, $7::time, $8::time, $9)
    `,
    values,
  );
}

async function persistCompletionProof(
  userId: string,
  schoolId: string,
  integrationId: string,
  workflowId: string,
  data: any,
  intelligence: any,
): Promise<void> {
  const profile = data?.profile ?? {};
  const projectionLow = toInt(intelligence?.recoveryPulseLowCents, 0);
  const projectionHigh = toInt(intelligence?.recoveryPulseHighCents, 0);
  const opportunity = Math.round((projectionLow + projectionHigh) / 2);

  await pool.query(
    `
      INSERT INTO lead_diagnostics (
        user_id, school_id, school_name_input, monthly_trial_volume, show_rate_estimate,
        no_show_rate_estimate, estimated_student_value_cents, estimated_leakage_cents,
        estimated_recovery_low_cents, estimated_recovery_high_cents, selected_cta, converted_to_signup_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'onboarding_complete', NOW())
    `,
    [
      userId,
      schoolId,
      profile.schoolName || '',
      toInt(profile.monthlyTrialVolume, 0),
      1 - toPercent(profile.noShowRate, 0),
      toPercent(profile.noShowRate, 0),
      dollarsToCents(profile.studentValue, 0),
      Math.round(
        toInt(profile.monthlyTrialVolume, 0)
        * toPercent(profile.noShowRate, 0)
        * dollarsToCents(profile.studentValue, 0),
      ),
      projectionLow,
      projectionHigh,
    ],
  );

  await pool.query(
    `
      INSERT INTO sync_logs (integration_id, status, records_seen, records_imported, completed_at)
      VALUES ($1, $2, $3, $4, NOW())
    `,
    [
      integrationId,
      String(data?.integration?.connectionStatus || 'not-started').replace(/-/g, '_'),
      Math.max(6, Math.round(toInt(profile.monthlyTrialVolume, 28) / 2)),
      data?.integration?.connectionStatus === 'connected' || data?.integration?.connectionStatus === 'fallback-active' ? Math.max(3, Math.round(toInt(profile.monthlyTrialVolume, 28) / 3)) : 0,
    ],
  );

  if (data?.automation?.ghostTrialStatus === 'complete') {
    await pool.query(
      `
        INSERT INTO workflow_simulations (workflow_id, school_id, simulation_type, status, events_json)
        VALUES ($1, $2, 'ghost_trial', 'complete', $3::jsonb)
      `,
      [workflowId, schoolId, JSON.stringify(data?.automation?.copyVariants ?? [])],
    );
  }

  if (data?.integration?.shadowSyncStatus === 'complete') {
    await pool.query(
      `
        INSERT INTO shadow_simulations (school_id, integration_id, lookback_days, status, summary_json)
        VALUES ($1, $2, 14, 'complete', $3::jsonb)
      `,
      [schoolId, integrationId, JSON.stringify({ summary: data?.integration?.shadowSyncSummary || '' })],
    );
  }

  await pool.query(
    `
      INSERT INTO data_quality_snapshots (
        school_id, integration_id, data_confidence_score, percent_with_phone, percent_with_email,
        percent_with_class_time, percent_with_attendance_status, percent_duplicate, highest_impact_fix
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, 0.02, $8)
    `,
    [
      schoolId,
      integrationId,
      toInt(intelligence?.dataConfidenceScore, 0),
      profile.phone ? 0.98 : 0.72,
      profile.email ? 0.99 : 0.78,
      profile.classTypes ? 0.94 : 0.68,
      data?.trialConfig?.noShowDetection === 'integration-status' ? 0.96 : 0.74,
      intelligence?.highestImpactAutoFix || '',
    ],
  );

  await pool.query(
    `
      INSERT INTO benchmark_snapshots (
        school_id, cohort_key, cohort_size, region, discipline, trial_volume_band,
        software_provider, benchmark_show_rate, benchmark_no_show_rebooking_rate,
        benchmark_contact_speed_minutes, display_allowed
      )
      VALUES ($1, $2, $3, 'San Diego', $4, $5, $6, 0.68, 0.31, 23, $7)
    `,
    [
      schoolId,
      `sd-${profile.discipline || 'martial-arts'}-${toInt(profile.monthlyTrialVolume, 0) >= 12 ? 'active' : 'small'}`,
      toInt(intelligence?.benchmarkCohortSize, 0),
      profile.discipline || '',
      toInt(profile.monthlyTrialVolume, 0) >= 30 ? '30-plus' : 'under-30',
      data?.integration?.provider || profile.currentSoftware || '',
      Boolean(intelligence?.benchmarkDisplayAllowed),
    ],
  );

  await pool.query(
    `
      INSERT INTO first_win_events (school_id, user_id, event_type, description, estimated_opportunity_cents, owner_notified_at)
      VALUES ($1, $2, 'FIRST_WIN_ARMED', $3, $4, NULL)
    `,
    [
      schoolId,
      userId,
      'First Win Engine armed for first reply, rebooked trial, or recovered opportunity.',
      opportunity,
    ],
  );

  const sentry = await pool.query(
    `
      INSERT INTO activation_sentry_events (school_id, state, severity, recommended_fix, metadata_json)
      VALUES ($1, $2, $3, $4, $5::jsonb)
      RETURNING activation_sentry_event_id
    `,
    [
      schoolId,
      intelligence?.activationSentryState || 'attention',
      intelligence?.activationSentryState === 'blocked' ? 'blocked' : 'attention',
      intelligence?.activationSentryFix || '',
      JSON.stringify({ stage: data?.activeStage, route: intelligence?.recommendedIntegrationPath }),
    ],
  );

  if (data?.operations?.autoFixStatus && data.operations.autoFixStatus !== 'idle') {
    await pool.query(
      `
        INSERT INTO autofix_flows (school_id, activation_sentry_event_id, flow_type, status, recommended_fix, alternate_path)
        VALUES ($1, $2, 'onboarding_dashboard_fix', $3, $4, $5)
      `,
      [
        schoolId,
        sentry.rows[0].activation_sentry_event_id,
        data.operations.autoFixStatus,
        intelligence?.highestImpactAutoFix || intelligence?.activationSentryFix || '',
        intelligence?.recommendedIntegrationPath || '',
      ],
    );
  }

  for (const message of data?.momentumMessages ?? []) {
    await pool.query(
      `
        INSERT INTO momentum_messages (school_id, user_id, message_day, message_type, subject, body, recommended_action)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
      `,
      [
        schoolId,
        userId,
        toInt(message.day, 0),
        message.label || 'momentum',
        message.subject || '',
        message.body || '',
        intelligence?.recommendedNextAction || '',
      ],
    );
  }
}

async function persistOperationalRecords(
  email: string,
  data: any,
  intelligence: any,
  options: { completionProof?: boolean } = {},
): Promise<void> {
  const userId = await upsertUser(email, data);
  await upsertSubscription(userId, data);
  const schoolId = await upsertSchool(userId, data);
  await upsertIntelligence(userId, schoolId, data, intelligence);
  await upsertRoute(userId, schoolId, data, intelligence);
  await insertWebsiteScan(schoolId, data);
  const integrationId = await upsertIntegration(schoolId, data);
  const workflowId = await persistWorkflow(schoolId, data);
  await upsertTrialConfig(schoolId, data);

  if (options.completionProof) {
    await persistCompletionProof(userId, schoolId, integrationId, workflowId, data, intelligence);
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

  // Note: heavy operational-record persistence (schools, integrations,
  // workflows, etc.) deliberately runs only on `complete` and
  // `first-recovery-report`, not here. The autosave fires every 500ms while
  // the user types — running ~10 queries (including DELETE+INSERT into
  // workflow_steps) every keystroke produced races and partial-data errors
  // that 500'd the whole save.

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

    try {
      await persistOperationalRecords(email, body.data ?? {}, body.intelligence ?? {}, {
        completionProof: true,
      });
    } catch (err: any) {
      // Operational-record failures shouldn't block the onboarding-complete
      // response — the session snapshot and audit log already saved above.
      console.error('Onboarding complete: persistOperationalRecords failed:', err.message, err.stack);
    }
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

    try {
      await persistOperationalRecords(email, body.data ?? {}, body.intelligence ?? {});
    } catch (err: any) {
      console.error('First-recovery-report: persistOperationalRecords failed:', err.message, err.stack);
    }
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
  if (url.searchParams.get('view') === 'metrics') {
    const result = await pool.query(
      `
        SELECT onboarding_data, intelligence, completed_at, first_report_sent_at, updated_at
        FROM onboarding_sessions
        WHERE email = $1
        LIMIT 1
      `,
      [email],
    );
    const row = result.rows[0];
    const data = row?.onboarding_data ?? {};
    const intelligence = row?.intelligence ?? {};
    const profile = data.profile ?? {};
    const monthlyTrials = toInt(profile.monthlyTrialVolume, 28);
    const noShowRate = toPercent(profile.noShowRate, 0.3);
    const missedTrials = Math.round(monthlyTrials * noShowRate);

    return json(200, {
      success: true,
      persisted: true,
      metrics: row
        ? {
            active_automations: data.automation?.activated ? 5 : 0,
            upcoming_trials_monitored: Math.max(3, Math.round(monthlyTrials / 3)),
            reminders_scheduled: Math.max(9, monthlyTrials),
            no_show_recovery_target: Math.max(1, Math.round(missedTrials * 0.25)),
            data_confidence_score: intelligence.dataConfidenceScore ?? null,
            enrollment_discipline_score: intelligence.enrollmentDisciplineScore ?? null,
            recovery_pulse_low_cents: intelligence.recoveryPulseLowCents ?? null,
            recovery_pulse_high_cents: intelligence.recoveryPulseHighCents ?? null,
            completed_at: row.completed_at,
            first_report_sent_at: row.first_report_sent_at,
            updated_at: row.updated_at,
          }
        : null,
    });
  }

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
    // Surface message + Postgres error code (if any) so the frontend / browser
    // DevTools can show what actually failed. Stack trace stays in logs only.
    return json(500, {
      error: 'Onboarding request failed',
      message: err?.message || String(err),
      code: err?.code,
    });
  }
};
