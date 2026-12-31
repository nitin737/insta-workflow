-- Idempotent migration script for existing resume-api PostgreSQL databases.
-- Converts naive TIMESTAMP metadata columns to TIMESTAMP WITH TIME ZONE (TIMESTAMPTZ),
-- assuming existing values were written in UTC (default container timezone).
-- Safe to run on databases where columns are already TIMESTAMPTZ.

ALTER TABLE generation_jobs
    ALTER COLUMN created_at TYPE TIMESTAMP WITH TIME ZONE USING created_at AT TIME ZONE 'UTC',
    ALTER COLUMN updated_at TYPE TIMESTAMP WITH TIME ZONE USING updated_at AT TIME ZONE 'UTC',
    ALTER COLUMN completed_at TYPE TIMESTAMP WITH TIME ZONE USING completed_at AT TIME ZONE 'UTC';

ALTER TABLE resume_data
    ALTER COLUMN created_at TYPE TIMESTAMP WITH TIME ZONE USING created_at AT TIME ZONE 'UTC',
    ALTER COLUMN updated_at TYPE TIMESTAMP WITH TIME ZONE USING updated_at AT TIME ZONE 'UTC';

ALTER TABLE resume_versions
    ALTER COLUMN created_at TYPE TIMESTAMP WITH TIME ZONE USING created_at AT TIME ZONE 'UTC';
