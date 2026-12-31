# Multi-Account Instagram Registry & Flyway Setup

This document details the high-level changes made to introduce Flyway schema migrations, encrypted multi-account Instagram credential storage, the `/api/v1/instagram-accounts` registry API, and secret redaction in `insta-api`.

## Overview
Previously, `insta-api` relied on Hibernate `ddl-auto=update` and a single global Instagram account configured through `INSTAGRAM_ACCOUNT_ID` and `INSTAGRAM_ACCESS_TOKEN`. This foundation adds repeatable Flyway migrations (`V1` baseline + additive `V2`), AES-256-GCM encrypted token storage, a CRUD registry API with derived token health status, and regex-based secret redaction.

## Configuration Updates
- **Dependencies Added** (`insta-api/build.gradle`, Spring Boot `4.1.0` BOM-managed):
  - `org.springframework.boot:spring-boot-starter-flyway`
  - `org.flywaydb:flyway-database-postgresql`
- **Properties File Updates** (`insta-api/src/main/resources/application.properties`):
  - `spring.jpa.hibernate.ddl-auto=validate`
  - `spring.flyway.enabled=true`
  - `spring.flyway.baseline-on-migrate=true`
  - `spring.flyway.baseline-version=0`
  - `instagram.encryption.key=${INSTAGRAM_TOKEN_ENCRYPTION_KEY:}`
  - `instagram.encryption.key-version=${INSTAGRAM_TOKEN_ENCRYPTION_KEY_VERSION:1}`
- **Environment Variables** (documented in `.env.example`):
  - `INSTAGRAM_TOKEN_ENCRYPTION_KEY`: Base64-encoded 32-byte (256-bit) master key used for `AES/GCM/NoPadding` encryption. Generate locally with `openssl rand -base64 32`. When unset or invalid, `insta-api` still boots normally and returns `503` on token create/rotate operations without mutating database rows.
  - `INSTAGRAM_TOKEN_ENCRYPTION_KEY_VERSION`: Key version tag embedded in the encrypted envelope (default `1`).

## Flyway Migrations & Pre-Deploy Check
- `V1__baseline_existing_schema.sql`: Captures pre-E02 tables (`jobs`, `job_image_urls`, `brand_kits`, `carousel_drafts`, `post_insights`) using `CREATE TABLE IF NOT EXISTS` compatible with both PostgreSQL and H2 `MODE=PostgreSQL`.
- `V2__multi_account_publishing.sql`: Additive migration adding `instagram_accounts` (`tenant_id`, unique `(tenant_id, ig_user_id)`), `brand_kits.instagram_account_id`, `jobs.brand_kit_id`, `jobs.instagram_account_id`, `jobs.media_format` (default `'CAROUSEL'`), and `post_insights.instagram_account_id`. Foreign keys on `brand_kits` and `jobs` use `ON DELETE RESTRICT`.
- **Pre-deploy live database inspection:** Before running `V1`/`V2` against an existing PostgreSQL/Supabase instance managed previously by `ddl-auto=update`, inspect the live schema (for example, `pg_dump --schema-only` or `\dt+`) to confirm there is no column or index drift relative to the current JPA entities before `baseline-on-migrate=true` baselines at version `0` (so `V1` executes idempotently).

## Token Encryption & Secret Redaction
- **`InstagramTokenCryptoService.java`**: Uses JDK `AES/GCM/NoPadding` with a fresh 12-byte `SecureRandom` IV, 128-bit GCM tag, row-bound AAD (`{tenantId}:{accountId}`), and envelope format `v1:{keyVersion}:{base64(iv)}:{base64(ciphertext+tag)}`. Fails closed with `EncryptionKeyUnavailableException` when the key is missing/invalid and `TokenDecryptionException` on tampered envelopes, AAD mismatches, malformed formats, or key-version mismatches (never including plaintext or ciphertext in exception messages).
- **`SecretRedactor.java`**: Scrubs `access_token=[^&\s"']+` to `access_token=[REDACTED]`.
- **`InstagramAccount.java`**: Pre-assigns a `UUID` before encryption so AAD matches on the single insert, and explicitly excludes `encryptedAccessToken` from `toString()`.

## Registry API (`/api/v1/instagram-accounts`)
All endpoints use `DEFAULT_TENANT_ID = 1L`, `@CrossOrigin(origins = "*")`, and never return raw access tokens or token hints/suffixes:
- `GET /api/v1/instagram-accounts` — List accounts sorted by `handle`.
- `GET /api/v1/instagram-accounts/{id}` — Fetch single account (`400` malformed UUID, `404` missing).
- `POST /api/v1/instagram-accounts` — Create account (`201`, `400` validation, `409` duplicate `(tenant_id, ig_user_id)`, `503` missing/invalid encryption key).
- `PATCH /api/v1/instagram-accounts/{id}` — Partial update parsed via Jackson 2 `JsonNode` so omitted keys remain unchanged and explicit `null` clears `displayName` or `tokenExpiresAt`. Supports token rotation, `disconnected: true`, and `disconnected: false` with validation checked before encryption-key checks.
- `DELETE /api/v1/instagram-accounts/{id}` — Delete unreferenced account (`204`, `404` missing, `409` if referenced by any `BrandKit` or `Job`).

Read-time derived `status` values:
- `DISCONNECTED`: stored status is `DISCONNECTED` or no token is configured.
- `EXPIRED`: `tokenExpiresAt < now`.
- `EXPIRING_SOON`: `now <= tokenExpiresAt <= now + 7d`.
- `ACTIVE`: otherwise.
