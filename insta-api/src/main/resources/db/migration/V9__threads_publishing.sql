-- V9 additive migration for Threads publishing support.
-- Standard SQL compatible with PostgreSQL and H2 MODE=PostgreSQL (use TIMESTAMP WITH TIME ZONE).

CREATE TABLE IF NOT EXISTS threads_accounts (
    id UUID PRIMARY KEY,
    tenant_id BIGINT NOT NULL,
    threads_user_id VARCHAR(128) NOT NULL,
    handle VARCHAR(128) NOT NULL,
    display_name VARCHAR(255),
    encrypted_access_token TEXT,
    token_expires_at TIMESTAMP WITH TIME ZONE,
    token_updated_at TIMESTAMP WITH TIME ZONE,
    status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT uk_threads_accounts_tenant_user UNIQUE (tenant_id, threads_user_id)
);

CREATE INDEX IF NOT EXISTS idx_threads_accounts_tenant_id ON threads_accounts (tenant_id);

ALTER TABLE brand_kits
    ADD COLUMN IF NOT EXISTS threads_account_id UUID REFERENCES threads_accounts (id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_brand_kits_threads_account ON brand_kits (threads_account_id);

ALTER TABLE jobs
    ADD COLUMN IF NOT EXISTS threads_account_id UUID REFERENCES threads_accounts (id) ON DELETE RESTRICT;

ALTER TABLE jobs
    ADD COLUMN IF NOT EXISTS publish_to_threads BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE jobs
    ADD COLUMN IF NOT EXISTS threads_status VARCHAR(32);

ALTER TABLE jobs
    ADD COLUMN IF NOT EXISTS threads_container_id VARCHAR(128);

ALTER TABLE jobs
    ADD COLUMN IF NOT EXISTS threads_media_id VARCHAR(128);

ALTER TABLE jobs
    ADD COLUMN IF NOT EXISTS threads_text TEXT;

ALTER TABLE jobs
    ADD COLUMN IF NOT EXISTS threads_error_message TEXT;

CREATE INDEX IF NOT EXISTS idx_jobs_threads_account_id ON jobs (threads_account_id);
CREATE INDEX IF NOT EXISTS idx_jobs_threads_status ON jobs (threads_status);
