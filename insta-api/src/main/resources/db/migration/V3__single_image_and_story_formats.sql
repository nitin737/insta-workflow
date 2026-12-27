-- V3 additive migration for E03 single-image and story formats (source_job_id also consumed by E04).

ALTER TABLE jobs
    ADD COLUMN IF NOT EXISTS source_job_id UUID REFERENCES jobs (id) ON DELETE SET NULL;

ALTER TABLE jobs
    ADD COLUMN IF NOT EXISTS aspect_ratio VARCHAR(8);

CREATE INDEX IF NOT EXISTS idx_jobs_source_job_id ON jobs (source_job_id);
