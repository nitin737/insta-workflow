-- V11 additive indexes for latest-snapshot-per-post analytics queries.
-- Standard SQL compatible with PostgreSQL and H2 MODE=PostgreSQL.

CREATE INDEX IF NOT EXISTS idx_post_insights_job_captured
    ON post_insights (job_id, captured_at);

CREATE INDEX IF NOT EXISTS idx_post_insights_media_captured
    ON post_insights (instagram_media_id, captured_at);
