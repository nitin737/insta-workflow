-- Migration script for existing resume-api `tenants` rows into the centralized auth-service schema.
-- Safe to run multiple times (idempotent).

-- 1. Ensure new columns exist on `tenants`
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE tenants
    ALTER COLUMN updated_at TYPE TIMESTAMP WITH TIME ZONE USING updated_at AT TIME ZONE 'UTC';
ALTER TABLE tenants ALTER COLUMN api_key_hash DROP NOT NULL;

-- 2. Backfill default role for any tenant missing roles
INSERT INTO tenant_roles (tenant_id, role)
SELECT t.id, 'ROLE_TENANT'
FROM tenants t
WHERE NOT EXISTS (
    SELECT 1 FROM tenant_roles tr WHERE tr.tenant_id = t.id
);

-- 3. Backfill default scopes for existing resume-api tenants
INSERT INTO tenant_scopes (tenant_id, scope)
SELECT t.id, s.scope
FROM tenants t
CROSS JOIN (VALUES ('resume:read'), ('resume:write')) AS s(scope)
WHERE NOT EXISTS (
    SELECT 1 FROM tenant_scopes ts WHERE ts.tenant_id = t.id AND ts.scope = s.scope
);

-- 4. Copy legacy tenants.api_key_hash into api_keys table if not already present
INSERT INTO api_keys (id, tenant_id, key_hash, key_prefix, label, revoked, created_at)
SELECT
    gen_random_uuid(),
    t.id,
    t.api_key_hash,
    'legacy',
    'Migrated legacy key',
    FALSE,
    COALESCE(t.created_at, NOW())
FROM tenants t
WHERE t.api_key_hash IS NOT NULL
  AND NOT EXISTS (
      SELECT 1 FROM api_keys ak WHERE ak.key_hash = t.api_key_hash
  );
