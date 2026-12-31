-- V5: Standardize remaining naive TIMESTAMP columns to TIMESTAMP WITH TIME ZONE (TIMESTAMPTZ).
-- Separate single-column ALTER statements stay compatible with both PostgreSQL and H2 MODE=PostgreSQL.
-- Session timezone is set to UTC so naive PostgreSQL TIMESTAMP values convert explicitly as UTC.

SET TIME ZONE 'UTC';

ALTER TABLE jobs ALTER COLUMN scheduled_at SET DATA TYPE TIMESTAMP WITH TIME ZONE;
ALTER TABLE jobs ALTER COLUMN created_at SET DATA TYPE TIMESTAMP WITH TIME ZONE;
ALTER TABLE jobs ALTER COLUMN updated_at SET DATA TYPE TIMESTAMP WITH TIME ZONE;
ALTER TABLE post_insights ALTER COLUMN captured_at SET DATA TYPE TIMESTAMP WITH TIME ZONE;
