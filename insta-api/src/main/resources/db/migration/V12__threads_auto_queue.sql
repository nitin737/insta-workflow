-- V12 additive migration for standalone Threads text post Auto-Queue scheduling.
-- Leaves V7 Instagram auto_queue_* tables untouched.
-- Standard SQL compatible with PostgreSQL and H2 MODE=PostgreSQL (use TIMESTAMP WITH TIME ZONE).

CREATE TABLE IF NOT EXISTS threads_auto_queue_schedules (
    id UUID PRIMARY KEY,
    tenant_id BIGINT NOT NULL,
    threads_account_id UUID NOT NULL REFERENCES threads_accounts (id) ON DELETE RESTRICT,
    brand_kit_id VARCHAR(128),
    enabled BOOLEAN NOT NULL DEFAULT FALSE,
    timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
    slot_times_json TEXT NOT NULL,
    generate_at_time VARCHAR(5) NOT NULL DEFAULT '20:00',
    style_rotation_json TEXT NOT NULL,
    rotation_cursor INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT uk_threads_aq_sched_tenant_account UNIQUE (tenant_id, threads_account_id)
);

CREATE INDEX IF NOT EXISTS idx_threads_aq_sched_tenant_enabled
    ON threads_auto_queue_schedules (tenant_id, enabled);

CREATE TABLE IF NOT EXISTS threads_auto_queue_topics (
    id UUID PRIMARY KEY,
    tenant_id BIGINT NOT NULL,
    threads_account_id UUID REFERENCES threads_accounts (id) ON DELETE RESTRICT,
    topic VARCHAR(255) NOT NULL,
    pillar VARCHAR(128),
    tone VARCHAR(64),
    post_style VARCHAR(32) NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'PENDING',
    used_job_id UUID REFERENCES jobs (id) ON DELETE SET NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    source VARCHAR(32) NOT NULL DEFAULT 'MANUAL',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_threads_aq_topics_lookup
    ON threads_auto_queue_topics (tenant_id, status, post_style, sort_order);

CREATE TABLE IF NOT EXISTS threads_auto_queue_slots (
    id UUID PRIMARY KEY,
    tenant_id BIGINT NOT NULL,
    schedule_id UUID NOT NULL REFERENCES threads_auto_queue_schedules (id) ON DELETE CASCADE,
    threads_account_id UUID NOT NULL,
    scheduled_at TIMESTAMP WITH TIME ZONE NOT NULL,
    slot_label VARCHAR(64) NOT NULL,
    job_id UUID REFERENCES jobs (id) ON DELETE SET NULL,
    slot_state VARCHAR(24) NOT NULL,
    source_kind VARCHAR(32),
    post_style VARCHAR(32),
    pillar VARCHAR(128),
    tone VARCHAR(64),
    rotation_index INTEGER,
    error_code VARCHAR(32),
    error_message TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT uk_threads_aq_slot_account_time UNIQUE (tenant_id, threads_account_id, scheduled_at)
);

CREATE INDEX IF NOT EXISTS idx_threads_aq_slots_tenant_sched
    ON threads_auto_queue_slots (tenant_id, scheduled_at);
