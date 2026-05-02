-- MatBoss Online — Database Migration
-- Database: matboss_online
-- Run this ONCE to set up the schema.

-- 1. Create the database (run as superuser if needed):
-- CREATE DATABASE matboss_online;

-- 2. Connect to matboss_online, then run everything below.

-- ============================================
-- AVAILABILITY TABLE
-- Stores all bookable time slots (91 days out)
-- ============================================
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS availability (
    id              SERIAL PRIMARY KEY,
    slot_date       DATE NOT NULL,
    start_time      TIME NOT NULL,
    end_time        TIME NOT NULL,
    is_booked       BOOLEAN NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- Prevent duplicate slots on the same date/time
    UNIQUE (slot_date, start_time, end_time)
);

CREATE INDEX IF NOT EXISTS idx_availability_date
    ON availability (slot_date);

CREATE INDEX IF NOT EXISTS idx_availability_date_available
    ON availability (slot_date, is_booked)
    WHERE is_booked = FALSE;


-- ============================================
-- BOOKINGS TABLE
-- Stores confirmed booking records
-- ============================================
CREATE TABLE IF NOT EXISTS bookings (
    id                      SERIAL PRIMARY KEY,
    booking_id              VARCHAR(20) UNIQUE NOT NULL,   -- MAT-YYYYMMDD-XXXX
    slot_id                 INTEGER NOT NULL REFERENCES availability(id),
    school_name             VARCHAR(255) NOT NULL,
    owner_name              VARCHAR(255) NOT NULL,
    email                   VARCHAR(255) NOT NULL,
    phone                   VARCHAR(50) NOT NULL,
    num_students            INTEGER NOT NULL,
    current_software        VARCHAR(255) NOT NULL,
    website                 VARCHAR(255),
    monthly_trial_volume    INTEGER,
    biggest_challenge       TEXT,
    timezone                VARCHAR(100) NOT NULL DEFAULT 'America/Los_Angeles',
    status                  VARCHAR(20) NOT NULL DEFAULT 'confirmed',
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bookings_booking_id
    ON bookings (booking_id);

CREATE INDEX IF NOT EXISTS idx_bookings_email
    ON bookings (email);

CREATE INDEX IF NOT EXISTS idx_bookings_created
    ON bookings (created_at DESC);


-- ============================================
-- BLOG POSTS TABLE
-- Stores Make.com-ingested and manually managed news posts
-- ============================================
CREATE TABLE IF NOT EXISTS blog_posts (
    id              VARCHAR(120) PRIMARY KEY,
    slug            VARCHAR(255) NOT NULL UNIQUE,
    category        VARCHAR(50) NOT NULL,
    title           VARCHAR(255) NOT NULL,
    headline        VARCHAR(255) NOT NULL,
    excerpt         TEXT NOT NULL,
    published_date  DATE NOT NULL,
    thumbnail_url   TEXT NOT NULL,
    read_time       VARCHAR(32) NOT NULL,
    content         JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_blog_posts_published_date
    ON blog_posts (published_date DESC);

CREATE INDEX IF NOT EXISTS idx_blog_posts_category_published_date
    ON blog_posts (category, published_date DESC);


-- ============================================
-- POST-PAYMENT ONBOARDING TABLES
-- Supports the MatBoss onboarding flow after successful checkout.
-- ============================================
CREATE TABLE IF NOT EXISTS users (
    user_id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email                   TEXT UNIQUE NOT NULL,
    owner_name              TEXT NOT NULL,
    phone                   TEXT,
    status                  TEXT NOT NULL DEFAULT 'pending_onboarding',
    email_verified_at       TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS otp_tokens (
    otp_token_id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id                 UUID REFERENCES users(user_id) ON DELETE CASCADE,
    email                   TEXT NOT NULL,
    token_hash              TEXT NOT NULL,
    attempts                INTEGER NOT NULL DEFAULT 0,
    expires_at              TIMESTAMPTZ NOT NULL,
    consumed_at             TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS subscriptions (
    subscription_id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id                 UUID REFERENCES users(user_id) ON DELETE SET NULL,
    stripe_customer_id      TEXT,
    stripe_subscription_id  TEXT,
    status                  TEXT NOT NULL DEFAULT 'active',
    plan_name               TEXT NOT NULL DEFAULT 'MatBoss Enrollment Engine',
    current_period_end      TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS schools (
    school_id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id                 UUID REFERENCES users(user_id) ON DELETE SET NULL,
    school_name             TEXT NOT NULL,
    website_url             TEXT,
    address                 TEXT,
    phone                   TEXT,
    timezone                TEXT NOT NULL DEFAULT 'America/Los_Angeles',
    discipline              TEXT,
    current_software        TEXT,
    current_students        INTEGER,
    monthly_trial_volume    INTEGER,
    no_show_rate_estimate   NUMERIC(5,2),
    estimated_student_value_cents INTEGER,
    owner_goal              TEXT,
    owner_goal_target       INTEGER,
    follow_up_style         TEXT,
    profile_status          TEXT NOT NULL DEFAULT 'incomplete',
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS school_staff (
    school_staff_id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id               UUID REFERENCES schools(school_id) ON DELETE CASCADE,
    name                    TEXT NOT NULL,
    email                   TEXT,
    phone                   TEXT,
    role                    TEXT,
    receives_alerts         BOOLEAN NOT NULL DEFAULT TRUE,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS lead_diagnostics (
    diagnostic_id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    anonymous_session_id    TEXT,
    user_id                 UUID REFERENCES users(user_id) ON DELETE SET NULL,
    school_id               UUID REFERENCES schools(school_id) ON DELETE SET NULL,
    school_name_input       TEXT,
    monthly_trial_volume    INTEGER,
    show_rate_estimate      NUMERIC(5,2),
    no_show_rate_estimate   NUMERIC(5,2),
    estimated_student_value_cents INTEGER,
    estimated_leakage_cents INTEGER,
    estimated_recovery_low_cents INTEGER,
    estimated_recovery_high_cents INTEGER,
    selected_cta            TEXT,
    converted_to_signup_at  TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS onboarding_sessions (
    onboarding_session_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email                   TEXT UNIQUE NOT NULL,
    active_stage            TEXT NOT NULL DEFAULT 'profile',
    onboarding_data         JSONB NOT NULL DEFAULT '{}'::jsonb,
    intelligence            JSONB NOT NULL DEFAULT '{}'::jsonb,
    completed_at            TIMESTAMPTZ,
    first_report_sent_at    TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS onboarding_intelligence (
    onboarding_intelligence_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id                 UUID REFERENCES users(user_id) ON DELETE SET NULL,
    school_id               UUID REFERENCES schools(school_id) ON DELETE CASCADE,
    selected_playbook       TEXT,
    owner_persona           TEXT,
    follow_up_style_preference TEXT,
    complexity_score        INTEGER,
    activation_risk_score   INTEGER,
    integration_risk_score  INTEGER,
    data_confidence_score   INTEGER,
    enrollment_discipline_score INTEGER,
    recovery_pulse_low_cents INTEGER,
    recovery_pulse_high_cents INTEGER,
    estimated_time_to_first_recovered_opportunity_days NUMERIC(5,2),
    recommended_next_action TEXT,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS onboarding_routes (
    onboarding_route_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id                 UUID REFERENCES users(user_id) ON DELETE SET NULL,
    school_id               UUID REFERENCES schools(school_id) ON DELETE CASCADE,
    recommended_playbook    TEXT,
    recommended_integration_path TEXT,
    route_reason            TEXT,
    steps_skipped_json      JSONB NOT NULL DEFAULT '[]'::jsonb,
    steps_expanded_json     JSONB NOT NULL DEFAULT '[]'::jsonb,
    accepted_by_owner       BOOLEAN NOT NULL DEFAULT FALSE,
    overridden_by_owner     BOOLEAN NOT NULL DEFAULT FALSE,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS website_scans (
    website_scan_id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id               UUID REFERENCES schools(school_id) ON DELETE CASCADE,
    website_url             TEXT NOT NULL,
    status                  TEXT NOT NULL DEFAULT 'pending',
    detected_phone          TEXT,
    detected_address        TEXT,
    detected_disciplines_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    detected_booking_provider TEXT,
    detected_provider_confidence INTEGER,
    detected_widgets_json   JSONB NOT NULL DEFAULT '[]'::jsonb,
    raw_findings_summary    TEXT,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS places_lookups (
    places_lookup_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id                 UUID REFERENCES users(user_id) ON DELETE SET NULL,
    school_id               UUID REFERENCES schools(school_id) ON DELETE CASCADE,
    query                   TEXT NOT NULL,
    matched_name            TEXT,
    matched_address         TEXT,
    matched_phone           TEXT,
    matched_latitude        NUMERIC(10,7),
    matched_longitude       NUMERIC(10,7),
    matched_timezone        TEXT,
    confidence_score        INTEGER,
    owner_confirmed         BOOLEAN NOT NULL DEFAULT FALSE,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS integrations (
    integration_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id               UUID REFERENCES schools(school_id) ON DELETE CASCADE,
    provider                TEXT NOT NULL,
    integration_path        TEXT NOT NULL,
    status                  TEXT NOT NULL DEFAULT 'not_started',
    encrypted_credentials   TEXT,
    parser_confidence       INTEGER,
    last_tested_at          TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sync_logs (
    sync_log_id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    integration_id          UUID REFERENCES integrations(integration_id) ON DELETE CASCADE,
    status                  TEXT NOT NULL,
    records_seen            INTEGER NOT NULL DEFAULT 0,
    records_imported        INTEGER NOT NULL DEFAULT 0,
    error_message           TEXT,
    started_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at            TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS prospects (
    prospect_id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id               UUID REFERENCES schools(school_id) ON DELETE CASCADE,
    external_id             TEXT,
    first_name              TEXT,
    last_name               TEXT,
    student_name            TEXT,
    parent_name             TEXT,
    email                   TEXT,
    phone                   TEXT,
    age                     INTEGER,
    source                  TEXT,
    status                  TEXT NOT NULL DEFAULT 'new',
    opt_out_sms             BOOLEAN NOT NULL DEFAULT FALSE,
    opt_out_email           BOOLEAN NOT NULL DEFAULT FALSE,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS trials (
    trial_id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id               UUID REFERENCES schools(school_id) ON DELETE CASCADE,
    prospect_id             UUID REFERENCES prospects(prospect_id) ON DELETE SET NULL,
    integration_id          UUID REFERENCES integrations(integration_id) ON DELETE SET NULL,
    external_id             TEXT,
    scheduled_start_at      TIMESTAMPTZ,
    scheduled_end_at        TIMESTAMPTZ,
    class_name              TEXT,
    trial_type              TEXT,
    status                  TEXT NOT NULL DEFAULT 'scheduled',
    showed_at               TIMESTAMPTZ,
    no_showed_at            TIMESTAMPTZ,
    rebooked_at             TIMESTAMPTZ,
    enrolled_at             TIMESTAMPTZ,
    lost_at                 TIMESTAMPTZ,
    created_at_source       TIMESTAMPTZ,
    updated_at_source       TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS workflows (
    workflow_id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id               UUID REFERENCES schools(school_id) ON DELETE CASCADE,
    name                    TEXT NOT NULL,
    status                  TEXT NOT NULL DEFAULT 'draft',
    preset_name             TEXT,
    quiet_hours_start       TIME,
    quiet_hours_end         TIME,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS workflow_steps (
    workflow_step_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workflow_id             UUID REFERENCES workflows(workflow_id) ON DELETE CASCADE,
    step_order              INTEGER NOT NULL,
    trigger_name            TEXT NOT NULL,
    channel                 TEXT NOT NULL,
    delay_minutes           INTEGER NOT NULL DEFAULT 0,
    body_template           TEXT,
    creates_staff_action    BOOLEAN NOT NULL DEFAULT FALSE,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS workflow_runs (
    workflow_run_id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workflow_id             UUID REFERENCES workflows(workflow_id) ON DELETE SET NULL,
    prospect_id             UUID REFERENCES prospects(prospect_id) ON DELETE SET NULL,
    trial_id                UUID REFERENCES trials(trial_id) ON DELETE SET NULL,
    status                  TEXT NOT NULL DEFAULT 'scheduled',
    started_at              TIMESTAMPTZ,
    completed_at            TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS workflow_simulations (
    workflow_simulation_id  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workflow_id             UUID REFERENCES workflows(workflow_id) ON DELETE SET NULL,
    school_id               UUID REFERENCES schools(school_id) ON DELETE CASCADE,
    simulation_type         TEXT NOT NULL DEFAULT 'ghost_trial',
    status                  TEXT NOT NULL DEFAULT 'complete',
    events_json             JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS shadow_simulations (
    shadow_simulation_id    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id               UUID REFERENCES schools(school_id) ON DELETE CASCADE,
    integration_id          UUID REFERENCES integrations(integration_id) ON DELETE SET NULL,
    lookback_days           INTEGER NOT NULL DEFAULT 30,
    status                  TEXT NOT NULL DEFAULT 'complete',
    summary_json            JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS simulation_events (
    simulation_event_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shadow_simulation_id    UUID REFERENCES shadow_simulations(shadow_simulation_id) ON DELETE CASCADE,
    event_time              TIMESTAMPTZ,
    event_type              TEXT NOT NULL,
    description             TEXT NOT NULL,
    metadata_json           JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS trial_config (
    trial_config_id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id               UUID REFERENCES schools(school_id) ON DELETE CASCADE,
    trial_duration_days     INTEGER NOT NULL DEFAULT 7,
    reminder_offsets_json   JSONB NOT NULL DEFAULT '[1440,180,30]'::jsonb,
    no_show_recovery_delay_minutes INTEGER NOT NULL DEFAULT 15,
    second_attempt_delay_hours INTEGER NOT NULL DEFAULT 4,
    no_show_detection_method TEXT NOT NULL DEFAULT 'staff_marked',
    quiet_hours_start       TIME NOT NULL DEFAULT '20:00',
    quiet_hours_end         TIME NOT NULL DEFAULT '08:00',
    human_escalation_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS messages (
    message_id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id               UUID REFERENCES schools(school_id) ON DELETE CASCADE,
    prospect_id             UUID REFERENCES prospects(prospect_id) ON DELETE SET NULL,
    trial_id                UUID REFERENCES trials(trial_id) ON DELETE SET NULL,
    workflow_run_id         UUID REFERENCES workflow_runs(workflow_run_id) ON DELETE SET NULL,
    channel                 TEXT NOT NULL,
    recipient               TEXT NOT NULL,
    body                    TEXT NOT NULL,
    status                  TEXT NOT NULL DEFAULT 'queued',
    provider                TEXT,
    provider_message_id     TEXT,
    sent_at                 TIMESTAMPTZ,
    delivered_at            TIMESTAMPTZ,
    failed_at               TIMESTAMPTZ,
    error_code              TEXT,
    error_message           TEXT,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS message_events (
    message_event_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    message_id              UUID REFERENCES messages(message_id) ON DELETE CASCADE,
    event_type              TEXT NOT NULL,
    event_payload           JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS staff_actions (
    staff_action_id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id               UUID REFERENCES schools(school_id) ON DELETE CASCADE,
    prospect_id             UUID REFERENCES prospects(prospect_id) ON DELETE SET NULL,
    trial_id                UUID REFERENCES trials(trial_id) ON DELETE SET NULL,
    assigned_user_id        UUID REFERENCES users(user_id) ON DELETE SET NULL,
    action_type             TEXT NOT NULL,
    priority                TEXT NOT NULL DEFAULT 'normal',
    title                   TEXT NOT NULL,
    description             TEXT,
    status                  TEXT NOT NULL DEFAULT 'open',
    due_at                  TIMESTAMPTZ,
    completed_at            TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS data_quality_snapshots (
    data_quality_snapshot_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id               UUID REFERENCES schools(school_id) ON DELETE CASCADE,
    integration_id          UUID REFERENCES integrations(integration_id) ON DELETE SET NULL,
    data_confidence_score   INTEGER NOT NULL,
    percent_with_phone      NUMERIC(5,2),
    percent_with_email      NUMERIC(5,2),
    percent_with_class_time NUMERIC(5,2),
    percent_with_attendance_status NUMERIC(5,2),
    percent_duplicate       NUMERIC(5,2),
    highest_impact_fix      TEXT,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS benchmark_snapshots (
    benchmark_snapshot_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id               UUID REFERENCES schools(school_id) ON DELETE CASCADE,
    cohort_key              TEXT NOT NULL,
    cohort_size             INTEGER NOT NULL,
    region                  TEXT NOT NULL DEFAULT 'San Diego',
    discipline              TEXT,
    trial_volume_band       TEXT,
    software_provider       TEXT,
    benchmark_show_rate     NUMERIC(5,2),
    benchmark_no_show_rebooking_rate NUMERIC(5,2),
    benchmark_contact_speed_minutes INTEGER,
    display_allowed         BOOLEAN NOT NULL DEFAULT FALSE,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS first_win_events (
    first_win_event_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id               UUID REFERENCES schools(school_id) ON DELETE CASCADE,
    user_id                 UUID REFERENCES users(user_id) ON DELETE SET NULL,
    event_type              TEXT NOT NULL,
    trial_id                UUID REFERENCES trials(trial_id) ON DELETE SET NULL,
    workflow_id             UUID REFERENCES workflows(workflow_id) ON DELETE SET NULL,
    description             TEXT NOT NULL,
    estimated_opportunity_cents INTEGER,
    owner_notified_at       TIMESTAMPTZ,
    acknowledged_at         TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS activation_sentry_events (
    activation_sentry_event_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id               UUID REFERENCES schools(school_id) ON DELETE CASCADE,
    state                   TEXT NOT NULL,
    severity                TEXT NOT NULL DEFAULT 'attention',
    detected_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at             TIMESTAMPTZ,
    recommended_fix         TEXT NOT NULL,
    owner_flow_started_at   TIMESTAMPTZ,
    internal_alert_sent_at  TIMESTAMPTZ,
    metadata_json           JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS autofix_flows (
    autofix_flow_id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id               UUID REFERENCES schools(school_id) ON DELETE CASCADE,
    activation_sentry_event_id UUID REFERENCES activation_sentry_events(activation_sentry_event_id) ON DELETE SET NULL,
    flow_type               TEXT NOT NULL,
    status                  TEXT NOT NULL DEFAULT 'open',
    recommended_fix         TEXT NOT NULL,
    alternate_path          TEXT,
    started_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at            TIMESTAMPTZ,
    dismissed_at            TIMESTAMPTZ,
    result_metadata_json    JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS momentum_messages (
    momentum_message_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id               UUID REFERENCES schools(school_id) ON DELETE CASCADE,
    user_id                 UUID REFERENCES users(user_id) ON DELETE SET NULL,
    message_day             INTEGER NOT NULL,
    message_type            TEXT NOT NULL,
    subject                 TEXT NOT NULL,
    body                    TEXT NOT NULL,
    recommended_action      TEXT,
    sent_at                 TIMESTAMPTZ,
    opened_at               TIMESTAMPTZ,
    clicked_at              TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS metrics_daily (
    metrics_daily_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id               UUID REFERENCES schools(school_id) ON DELETE CASCADE,
    metric_date             DATE NOT NULL,
    trial_bookings          INTEGER NOT NULL DEFAULT 0,
    reminders_sent          INTEGER NOT NULL DEFAULT 0,
    no_shows_detected       INTEGER NOT NULL DEFAULT 0,
    recovery_messages_sent  INTEGER NOT NULL DEFAULT 0,
    replies_received        INTEGER NOT NULL DEFAULT 0,
    trials_rebooked         INTEGER NOT NULL DEFAULT 0,
    enrollments_influenced  INTEGER NOT NULL DEFAULT 0,
    estimated_recovered_cents INTEGER NOT NULL DEFAULT 0,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (school_id, metric_date)
);

CREATE TABLE IF NOT EXISTS audit_log (
    audit_log_id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id                 UUID REFERENCES users(user_id) ON DELETE SET NULL,
    school_id               UUID REFERENCES schools(school_id) ON DELETE SET NULL,
    event_type              TEXT NOT NULL,
    event_payload           JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_onboarding_sessions_email
    ON onboarding_sessions (email);

CREATE INDEX IF NOT EXISTS idx_schools_user_id
    ON schools (user_id);

CREATE INDEX IF NOT EXISTS idx_integrations_school_id
    ON integrations (school_id);

CREATE INDEX IF NOT EXISTS idx_trials_school_status
    ON trials (school_id, status);

CREATE INDEX IF NOT EXISTS idx_messages_school_created
    ON messages (school_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_log_event_type
    ON audit_log (event_type, created_at DESC);
