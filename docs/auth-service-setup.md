# Centralized Auth Service Setup & Architecture

This document summarizes the high-level changes made to separate authentication and authorization into a dedicated **`auth-service`** (Spring Boot, Java 21), decoupling `resume-api` and securing `insta-api` (GitHub Issue #5).

---

## High-Level Changes

1. **New `auth-service/` Module (Port `8083`)**
   - Spring Boot 3.3.0 / Java 21 service owning tenants, API keys, roles, scopes, and RS256 JWT signing.
   - Entities:
     - `Tenant` (`tenants`, `tenant_roles`, `tenant_scopes`) — retains nullable `api_key_hash` for seamless migration from legacy `resume-api` rows.
     - `ApiKey` (`api_keys`) — stores SHA-256 hashes, display prefix, label, expiration, revocation flag, and `last_used_at`.
   - Core Endpoints:
     - `GET /.well-known/jwks.json` — public RSA JWK Set for stateless token verification.
     - `GET /.well-known/openid-configuration` — minimal discovery metadata.
     - `POST /api/v1/auth/token` — exchanges `X-API-KEY` header (or JSON `{ "apiKey": "..." }`) for a short-lived RS256 JWT.
     - `POST /api/v1/auth/introspect` — validates a JWT or legacy `X-API-KEY` (fails closed unless `AUTH_INTERNAL_SERVICE_KEY` is configured and matched via `X-INTERNAL-SERVICE-KEY`).
     - `GET /api/v1/tenants/me` — authenticated tenant profile and API key metadata.
     - `POST /api/v1/tenants/api-key/rotate` — revokes active keys and returns a new API key once.
     - `POST/GET/PATCH /api/v1/admin/tenants/**` & `POST/DELETE /api/v1/admin/tenants/{id}/keys/**` — RBAC-protected (`ROLE_ADMIN` / `SCOPE_admin`) tenant and key lifecycle management.
   - Migration script: `auth-service/src/main/resources/db/migration/migrate_legacy_tenants.sql` (idempotent backfill from legacy `tenants` rows).

2. **`resume-api` Decoupled to Stateless JWT Resource Server**
   - Removed embedded `ApiKeyAuthenticationFilter`, `ApiKeyAuthenticationToken`, `Tenant`, and `TenantRepository` — `resume-api` no longer queries the `tenants` table.
   - Added `AuthenticatedTenant` principal record parsed from JWT claims (`sub`, `tenant_name`, `tier`, `roles`, `scopes`).
   - Updated `ResumeController`, `JobController`, `TenantController`, `TenantService`, and `RateLimitFilter` to read `AuthenticatedTenant`.
   - Added fine-grained scope enforcement (`resume:read`, `resume:write`, `ROLE_ADMIN`).
   - Added optional transitional `LegacyApiKeyFilter` + `AuthServiceIntrospectionClient` (SHA-256-keyed 30s TTL cache) when `AUTH_LEGACY_API_KEY_ENABLED=true`.
   - Kept `GET /api/v1/tenant/usage` in `resume-api`; deprecated `GET /api/v1/tenant/me`; `POST /api/v1/tenant/api-key/rotate` now returns `410 Gone` pointing to `auth-service`.

3. **`insta-api` Secured with JWT & Multi-Tenant Isolation**
   - Added `spring-boot-starter-security` and `spring-boot-starter-security-oauth2-resource-server` (Spring Boot 4.1.0).
   - Added `SecurityConfig` validating JWTs from `AUTH_JWKS_URI` and enforcing scopes (`carousel:read`, `carousel:generate`, `analytics:read`, `analytics:write`, `discovery:write`, `ROLE_ADMIN`).
   - Added nullable `tenant_id` column + index on `Job` entity and tenant-scoped queries in `JobRepository`, `GenerationService`, and `GenerationController`.

4. **Infrastructure & Configuration**
   - Added `auth-service` to `docker-compose.yml` and wired `AUTH_JWKS_URI` / `AUTH_SERVICE_URL` into `resume-api` and `insta-api`.
   - Updated `.env.example` with all `AUTH_*` environment variables.

---

## JWT Claims Contract

| Claim | Type | Description |
| :--- | :--- | :--- |
| `iss` | String | Issuer (`AUTH_ISSUER`) |
| `sub` | String | Numeric `tenant_id` |
| `tenant_name` | String | Tenant display name |
| `tier` | String | `free`, `pro`, or `enterprise` (used for rate limiting) |
| `roles` | String[] | e.g., `["ROLE_TENANT"]`, `["ROLE_ADMIN"]` |
| `scopes` / `scope` | String[] / String | Fine-grained permissions (`resume:read`, `resume:write`, `carousel:read`, `carousel:generate`, `analytics:read`, `analytics:write`, `discovery:write`, `admin`) |

---

## Quick Start

1. Set `AUTH_BOOTSTRAP_ADMIN_KEY` in `.env` (for example, `dev-admin-key-change-me`).
2. For production, configure persistent RSA keys via `AUTH_JWT_PRIVATE_KEY_PEM` (PKCS#8) and `AUTH_JWT_PUBLIC_KEY_PEM` (X.509). If omitted, `auth-service` generates an ephemeral 2048-bit keypair on startup (not suitable for production/restarts).
3. Start the stack with `docker compose up --build`.
4. Exchange the admin key for a JWT:
   ```bash
   curl -X POST http://localhost:8083/api/v1/auth/token \
     -H "X-API-KEY: dev-admin-key-change-me"
   ```
5. Provision a tenant using the returned Bearer token:
   ```bash
   curl -X POST http://localhost:8083/api/v1/admin/tenants \
     -H "Authorization: Bearer <admin-jwt>" \
     -H "Content-Type: application/json" \
     -d '{"name":"local-dev","tier":"pro","scopes":["resume:read","resume:write","carousel:read","carousel:generate"]}'
   ```
6. Exchange the tenant API key for a JWT and call `resume-api` (`http://localhost:8082`) or `insta-api` (`http://localhost:8081`) with `Authorization: Bearer <tenant-jwt>`.

---

## Migrating Existing `resume-api` Tenants

Run the idempotent migration script against PostgreSQL:

```bash
psql "$SPRING_DATASOURCE_URL" -f auth-service/src/main/resources/db/migration/migrate_legacy_tenants.sql
```

During the transition period, existing `resume-api` clients sending `X-API-KEY` continue to work via `LegacyApiKeyFilter` (which delegates to `auth-service`'s `/api/v1/auth/introspect` endpoint with a 30s TTL cache). Once all clients migrate to Bearer JWTs, set `AUTH_LEGACY_API_KEY_ENABLED=false`.
