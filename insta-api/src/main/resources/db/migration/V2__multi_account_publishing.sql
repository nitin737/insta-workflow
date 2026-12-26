-- V2 additive migration for E02 multi-account publishing.

CREATE TABLE IF NOT EXISTS instagram_accounts (
    id UUID PRIMARY KEY,
    tenant_id BIGINT NOT NULL,
    ig_user_id VARCHAR(128) NOT NULL,
    handle VARCHAR(128) NOT NULL,
    display_name VARCHAR(255),
    encrypted_access_token TEXT,
    token_expires_at TIMESTAMP WITH TIME ZONE,
    token_updated_at TIMESTAMP WITH TIME ZONE,
    status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT uk_ig_accounts_tenant_ig_user UNIQUE (tenant_id, ig_user_id)
);

CREATE INDEX IF NOT EXISTS idx_ig_accounts_tenant_id ON instagram_accounts (tenant_id);

ALTER TABLE brand_kits
    ADD COLUMN IF NOT EXISTS instagram_account_id UUID REFERENCES instagram_accounts (id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_brand_kits_ig_account ON brand_kits (instagram_account_id);

ALTER TABLE jobs
    ADD COLUMN IF NOT EXISTS brand_kit_id VARCHAR(128);

ALTER TABLE jobs
    ADD COLUMN IF NOT EXISTS instagram_account_id UUID REFERENCES instagram_accounts (id) ON DELETE RESTRICT;

ALTER TABLE jobs
    ADD COLUMN IF NOT EXISTS media_format VARCHAR(32) NOT NULL DEFAULT 'CAROUSEL';

CREATE INDEX IF NOT EXISTS idx_jobs_brand_kit_id ON jobs (brand_kit_id);
CREATE INDEX IF NOT EXISTS idx_jobs_ig_account_id ON jobs (instagram_account_id);

ALTER TABLE post_insights
    ADD COLUMN IF NOT EXISTS instagram_account_id UUID;

CREATE INDEX IF NOT EXISTS idx_post_insights_ig_account_id ON post_insights (instagram_account_id);
