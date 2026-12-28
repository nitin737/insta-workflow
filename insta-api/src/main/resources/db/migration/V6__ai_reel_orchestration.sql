ALTER TABLE ai_reel_jobs
    ADD COLUMN resumable BOOLEAN DEFAULT TRUE NOT NULL;

ALTER TABLE ai_reel_stages
    ADD COLUMN attempt INTEGER DEFAULT 1 NOT NULL;
ALTER TABLE ai_reel_stages
    ADD COLUMN progress INTEGER DEFAULT 0 NOT NULL;
ALTER TABLE ai_reel_stages
    ADD COLUMN redacted_error TEXT;
ALTER TABLE ai_reel_stages
    ADD COLUMN retryable BOOLEAN DEFAULT TRUE NOT NULL;

CREATE TABLE ai_reel_progress_events (
    id UUID PRIMARY KEY,
    job_id UUID NOT NULL,
    tenant_id BIGINT NOT NULL,
    sequence_number INTEGER NOT NULL,
    stage_name VARCHAR(64),
    state VARCHAR(32) NOT NULL,
    progress INTEGER NOT NULL,
    payload_json TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT fk_ai_reel_progress_events_job FOREIGN KEY (job_id) REFERENCES ai_reel_jobs(id) ON DELETE CASCADE
);

CREATE INDEX idx_ai_reel_progress_events_job_sequence
    ON ai_reel_progress_events (job_id, sequence_number);
