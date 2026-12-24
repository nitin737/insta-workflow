# Authentication & API Key Setup

> [!IMPORTANT]
> Authentication and API key management have been extracted from `resume-api` into the dedicated **`auth-service`**. See [`docs/auth-service-setup.md`](auth-service-setup.md) for the full architecture, environment variables, and migration guide.

---

## How Authentication Works Now

- **`auth-service` (port `8083`)** owns tenants, hashed API keys (`api_keys`), roles, and scopes, and issues short-lived **RS256 JWTs**.
  - Public JWKS endpoint: `GET /.well-known/jwks.json`
  - Token exchange endpoint: `POST /api/v1/auth/token` (accepts `X-API-KEY` header or `{ "apiKey": "..." }` body)
  - Introspection endpoint: `POST /api/v1/auth/introspect`
- **`resume-api` (port `8082` in Docker / `8080` local)** validates Bearer JWTs statelessly against `AUTH_JWKS_URI`.
  - No longer queries the `tenants` table directly.
  - Supports transitional `X-API-KEY` requests when `AUTH_LEGACY_API_KEY_ENABLED=true` by delegating to `auth-service`'s `/api/v1/auth/introspect` endpoint (cached 30s by SHA-256 hash).
  - Enforces scopes: `resume:read`, `resume:write` (or `ROLE_ADMIN`).
- **`insta-api` (port `8081`)** validates Bearer JWTs statelessly against `AUTH_JWKS_URI` and enforces scopes (`carousel:read`, `carousel:generate`, `analytics:read`, `analytics:write`, `discovery:write`, or `ROLE_ADMIN`) with `tenant_id` isolation on `Job` records.

---

## Provisioning a Tenant & API Key

Manual SQL inserts into `tenants` are no longer required.

1. Set `AUTH_BOOTSTRAP_ADMIN_KEY` in `.env` and start `auth-service`.
2. Exchange the admin key for a JWT:
   ```bash
   ADMIN_JWT=$(curl -s -X POST "http://localhost:8083/api/v1/auth/token" \
     -H "X-API-KEY: $AUTH_BOOTSTRAP_ADMIN_KEY" | jq -r '.accessToken')
   ```
3. Create a tenant:
   ```bash
   curl -X POST "http://localhost:8083/api/v1/admin/tenants" \
     -H "Authorization: Bearer $ADMIN_JWT" \
     -H "Content-Type: application/json" \
     -d '{"name":"local-dev","tier":"free","scopes":["resume:read","resume:write","carousel:read","carousel:generate"]}'
   ```
4. Exchange the returned tenant `apiKey` for a Bearer JWT:
   ```bash
   TENANT_JWT=$(curl -s -X POST "http://localhost:8083/api/v1/auth/token" \
     -H "X-API-KEY: <tenant-api-key>" | jq -r '.accessToken')
   ```
5. Call protected endpoints:
   ```bash
   curl -X POST "http://localhost:8082/api/v1/resumes" \
     -H "Content-Type: application/json" \
     -H "Authorization: Bearer $TENANT_JWT" \
     -d '{ ... }'
   ```

## Migrating Legacy `tenants` Rows

If upgrading from the embedded `resume-api` auth model, run:

```bash
psql "$SPRING_DATASOURCE_URL" -f auth-service/src/main/resources/db/migration/migrate_legacy_tenants.sql
```

## Key Rotation

`POST /api/v1/tenant/api-key/rotate` on `resume-api` is deprecated and returns `410 Gone`. Rotate keys via `auth-service`:

```bash
curl -X POST "http://localhost:8083/api/v1/tenants/api-key/rotate" \
  -H "Authorization: Bearer $TENANT_JWT"
```
