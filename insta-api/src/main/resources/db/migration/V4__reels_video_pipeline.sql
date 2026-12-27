-- V4 additive migration for E04 Reels video pipeline.
-- Builds on E03 V3 (jobs.source_job_id, jobs.aspect_ratio).

ALTER TABLE jobs
    ADD COLUMN IF NOT EXISTS video_url TEXT;

ALTER TABLE jobs
    ADD COLUMN IF NOT EXISTS cover_url TEXT;

ALTER TABLE jobs
    ADD COLUMN IF NOT EXISTS duration_seconds DOUBLE PRECISION;

ALTER TABLE jobs
    ADD COLUMN IF NOT EXISTS video_size_bytes BIGINT;

ALTER TABLE jobs
    ADD COLUMN IF NOT EXISTS audio_track_id VARCHAR(64);

ALTER TABLE jobs
    ADD COLUMN IF NOT EXISTS reel_spec_json TEXT;
