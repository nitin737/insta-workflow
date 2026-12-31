-- V1 baseline capturing existing pre-E02 insta-api schema.
-- Existing ddl-auto=update or shared PostgreSQL/Supabase databases baseline at version 0
-- (spring.flyway.baseline-on-migrate=true, spring.flyway.baseline-version=0) so V1's
-- idempotent CREATE TABLE IF NOT EXISTS statements still run even when other services
-- (e.g., auth-service, resume-api) already created tables in the shared public schema.

CREATE TABLE IF NOT EXISTS jobs (
    id UUID PRIMARY KEY,
    tenant_id BIGINT,
    topic VARCHAR(255),
    pillar VARCHAR(255),
    tone VARCHAR(255),
    template_name VARCHAR(255),
    status VARCHAR(255),
    carousel_json TEXT,
    caption TEXT,
    hashtags TEXT,
    scheduled_at TIMESTAMP,
    error_message TEXT,
    pdf_url VARCHAR(255),
    qa_score INTEGER,
    qa_notes TEXT,
    instagram_container_id VARCHAR(255),
    instagram_media_id VARCHAR(255),
    created_at TIMESTAMP,
    updated_at TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_jobs_tenant_id ON jobs (tenant_id);

CREATE TABLE IF NOT EXISTS job_image_urls (
    job_id UUID NOT NULL,
    url VARCHAR(255),
    CONSTRAINT fk_job_image_urls_job FOREIGN KEY (job_id) REFERENCES jobs (id)
);

CREATE TABLE IF NOT EXISTS brand_kits (
    id VARCHAR(128) PRIMARY KEY,
    tenant_id BIGINT NOT NULL,
    version INTEGER NOT NULL,
    name VARCHAR(255) NOT NULL,
    handle VARCHAR(128) NOT NULL,
    initials VARCHAR(8) NOT NULL,
    logo_data_url TEXT,
    accent VARCHAR(16) NOT NULL,
    secondary_accent VARCHAR(16) NOT NULL,
    bg_hex VARCHAR(16) NOT NULL,
    surface_hex VARCHAR(16) NOT NULL,
    bg_style VARCHAR(32) NOT NULL,
    font_pair VARCHAR(32) NOT NULL,
    cta_footer TEXT NOT NULL,
    is_default BOOLEAN NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_brand_kits_tenant_updated ON brand_kits (tenant_id, updated_at);

CREATE TABLE IF NOT EXISTS carousel_drafts (
    id VARCHAR(128) PRIMARY KEY,
    tenant_id BIGINT NOT NULL,
    version INTEGER NOT NULL,
    name VARCHAR(255) NOT NULL,
    source VARCHAR(32) NOT NULL,
    topic TEXT NOT NULL,
    pillar VARCHAR(128),
    tone VARCHAR(128),
    aspect_ratio VARCHAR(16) NOT NULL,
    handle VARCHAR(128) NOT NULL,
    header_theme VARCHAR(64) NOT NULL,
    custom_file_name VARCHAR(255),
    brand_kit_id VARCHAR(128),
    data_json TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_carousel_drafts_tenant_updated ON carousel_drafts (tenant_id, updated_at);

CREATE TABLE IF NOT EXISTS post_insights (
    id UUID PRIMARY KEY,
    job_id UUID,
    instagram_media_id VARCHAR(255),
    pillar VARCHAR(255),
    tone VARCHAR(255),
    impressions INTEGER NOT NULL,
    reach INTEGER NOT NULL,
    saved INTEGER NOT NULL,
    shares INTEGER NOT NULL,
    likes INTEGER NOT NULL,
    comments INTEGER NOT NULL,
    engagement_score DOUBLE PRECISION NOT NULL,
    captured_at TIMESTAMP
);
