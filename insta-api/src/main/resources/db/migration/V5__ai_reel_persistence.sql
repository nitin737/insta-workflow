CREATE TABLE ai_reel_projects (
    id UUID PRIMARY KEY,
    tenant_id BIGINT NOT NULL,
    version INTEGER NOT NULL,
    name VARCHAR(255),
    state_json TEXT NOT NULL,
    instagram_account_id UUID,
    brand_kit_id VARCHAR(128),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX idx_ai_reel_projects_tenant_updated
    ON ai_reel_projects (tenant_id, updated_at);

CREATE TABLE ai_reel_snapshots (
    id UUID PRIMARY KEY,
    project_id UUID NOT NULL,
    tenant_id BIGINT NOT NULL,
    project_version INTEGER NOT NULL,
    approval_json TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT fk_ai_reel_snapshots_project FOREIGN KEY (project_id) REFERENCES ai_reel_projects(id) ON DELETE CASCADE
);

CREATE TABLE ai_reel_jobs (
    id UUID PRIMARY KEY,
    project_id UUID NOT NULL,
    tenant_id BIGINT NOT NULL,
    status VARCHAR(32) NOT NULL,
    instagram_account_id UUID,
    brand_kit_id VARCHAR(128),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT fk_ai_reel_jobs_project FOREIGN KEY (project_id) REFERENCES ai_reel_projects(id) ON DELETE CASCADE
);

CREATE TABLE ai_reel_stages (
    id UUID PRIMARY KEY,
    job_id UUID NOT NULL,
    tenant_id BIGINT NOT NULL,
    name VARCHAR(64) NOT NULL,
    status VARCHAR(32) NOT NULL,
    output_json TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT fk_ai_reel_stages_job FOREIGN KEY (job_id) REFERENCES ai_reel_jobs(id) ON DELETE CASCADE
);
