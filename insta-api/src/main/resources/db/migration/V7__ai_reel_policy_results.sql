CREATE TABLE ai_reel_policy_results (
    id UUID PRIMARY KEY,
    job_id UUID NOT NULL,
    tenant_id BIGINT NOT NULL,
    phase VARCHAR(32) NOT NULL,
    policy_version VARCHAR(64) NOT NULL,
    area VARCHAR(64) NOT NULL,
    status VARCHAR(32) NOT NULL,
    code VARCHAR(64) NOT NULL,
    remediation TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT fk_ai_reel_policy_results_job FOREIGN KEY (job_id) REFERENCES ai_reel_jobs(id) ON DELETE CASCADE
);

CREATE INDEX idx_ai_reel_policy_results_job_phase
    ON ai_reel_policy_results (job_id, phase, created_at);
