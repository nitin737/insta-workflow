-- V14 additive migration: opt-in Threads auto-cross-post on Instagram Auto-Queue schedules.
-- Separate single-column ALTER TABLE statements for H2 MODE=PostgreSQL compatibility.

ALTER TABLE auto_queue_schedules
    ADD COLUMN IF NOT EXISTS auto_cross_post_to_threads BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE auto_queue_schedules
    ADD COLUMN IF NOT EXISTS threads_account_id UUID REFERENCES threads_accounts (id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_auto_queue_sched_threads_account
    ON auto_queue_schedules (threads_account_id);
