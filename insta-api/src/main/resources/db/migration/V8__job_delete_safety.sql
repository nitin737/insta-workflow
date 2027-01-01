-- V8 additive migration for safe job deletion (epic-job-management Story 1).
-- Standard SQL compatible with PostgreSQL and H2 MODE=PostgreSQL.

ALTER TABLE job_image_urls
    DROP CONSTRAINT IF EXISTS fk_job_image_urls_job;

ALTER TABLE job_image_urls
    ADD CONSTRAINT fk_job_image_urls_job
        FOREIGN KEY (job_id) REFERENCES jobs (id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_auto_queue_slots_job_id
    ON auto_queue_slots (job_id);
