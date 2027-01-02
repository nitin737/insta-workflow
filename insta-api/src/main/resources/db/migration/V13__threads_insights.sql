-- V13 additive migration for Threads insights tracking on post_insights.
-- Leaves all existing Instagram rows intact with platform = 'INSTAGRAM'.
-- Standard SQL compatible with PostgreSQL and H2 MODE=PostgreSQL (one ADD COLUMN per statement).

ALTER TABLE post_insights
    ADD COLUMN IF NOT EXISTS platform VARCHAR(16) NOT NULL DEFAULT 'INSTAGRAM';

ALTER TABLE post_insights
    ADD COLUMN IF NOT EXISTS threads_account_id UUID;

ALTER TABLE post_insights
    ADD COLUMN IF NOT EXISTS threads_media_id VARCHAR(128);

CREATE INDEX IF NOT EXISTS idx_post_insights_platform
    ON post_insights (platform);

CREATE INDEX IF NOT EXISTS idx_post_insights_threads_account_id
    ON post_insights (threads_account_id);
