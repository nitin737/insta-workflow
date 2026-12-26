---
id: 1
type: story
title: "Flyway schema baseline, encrypted account registry, and secret redaction"
parent: epic-multi-account-publishing
covers: ["E02-REQ-01", "E02-REQ-02", "E02-REQ-03", "E02-REQ-04", "E02-REQ-05"]
okrs: ["OKR-2"]
invariants: ["INV-1", "INV-2", "INV-6", "INV-7"]
context:
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/arch-epic-multi-account-publishing/arch-epic-multi-account-publishing.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/arch-epic-multi-account-publishing/contract.yaml
  - insta-api/build.gradle
  - .env.example
  - insta-api/src/main/resources/application.properties
  - insta-api/src/test/resources/application.properties
  - insta-api/src/main/java/com/instaworkflow/api/entity/Job.java
  - insta-api/src/main/java/com/instaworkflow/api/entity/BrandKitEntity.java
  - insta-api/src/main/java/com/instaworkflow/api/entity/CarouselDraftEntity.java
  - insta-api/src/main/java/com/instaworkflow/api/entity/PostInsight.java
  - insta-api/src/main/java/com/instaworkflow/api/controller/GenerationControllerAdvice.java
after: []
refined: true
hitl: false
risk: high
---

# Flyway schema baseline, encrypted account registry, and secret redaction

## Description

`insta-api` gains its multi-account foundation: repeatable Flyway migrations (`V1` baseline + additive `V2` schema with `ddl-auto=validate`), versioned AES-GCM token encryption that boots safely without a key and fails closed when saving/rotating secrets, the `/api/v1/instagram-accounts` registry API with derived token health, strict `SecretRedactor` scrubbing, and integration setup documentation.

- **Database & migrations:** Spring Boot `4.1.0` Flyway starter split (`spring-boot-starter-flyway` + `flyway-database-postgresql`), `V1`/`V2` portable across PostgreSQL and H2 `MODE=PostgreSQL`, `tenant_id` persisted on `instagram_accounts` and extended `jobs`, and `jobs.media_format` defaulting to `'CAROUSEL'`.
- **Crypto & registry:** `InstagramTokenCryptoService` (`AES/GCM/NoPadding`, Base64 32-byte key, AAD `{tenantId}:{accountId}`), `InstagramAccountController` CRUD with `JsonNode` `PATCH` semantics, derived `EXPIRING_SOON` (`<= 7d`)/`EXPIRED`/`DISCONNECTED` status, and `409 Conflict` uniqueness and referential delete guards.
- **Redaction & docs:** `SecretRedactor` helper, zero `tokenHint` in responses, `encryptedAccessToken` excluded from `toString()`, `docs/multi-account-setup.md`, and `.env.example` documentation.

## Requirements

- **E02-REQ-01 — Flyway schema baseline & V2 multi-account schema (`INV-6`, `INV-7`):**
  - `insta-api` shall add `org.springframework.boot:spring-boot-starter-flyway` and `org.flywaydb:flyway-database-postgresql` and enable Flyway with `baseline-on-migrate=true`, `baseline-version=1`, `ddl-auto=validate`, and H2 `MODE=PostgreSQL` in tests.
  - `insta-api` shall ship `V1__baseline_existing_schema.sql` (`CREATE TABLE IF NOT EXISTS` matching pre-E02 JPA entities) and additive `V2__multi_account_publishing.sql` creating `instagram_accounts` (with `tenant_id` and `uk_ig_accounts_tenant_ig_user`), adding `brand_kits.instagram_account_id` (`ON DELETE RESTRICT`), `jobs.brand_kit_id`, `jobs.instagram_account_id` (`ON DELETE RESTRICT`), `jobs.media_format` (`NOT NULL DEFAULT 'CAROUSEL'`), and nullable `post_insights.instagram_account_id`.
- **E02-REQ-02 — Versioned AES-GCM token encryption & fail-closed key (`INV-1`, `MVP INV-5`):**
  - `InstagramTokenCryptoService` shall encrypt tokens using `AES/GCM/NoPadding` with a Base64-decoded 32-byte key from `INSTAGRAM_TOKEN_ENCRYPTION_KEY`, `keyVersion` from `INSTAGRAM_TOKEN_ENCRYPTION_KEY_VERSION` (default `"1"`), a fresh 12-byte random IV, a 128-bit GCM tag, AAD `{tenantId}:{accountId}`, and envelope format `v1:{keyVersion}:{base64(iv)}:{base64(ciphertext+tag)}`.
  - `insta-api` shall boot normally when `INSTAGRAM_TOKEN_ENCRYPTION_KEY` is unset.
  - IF `POST` or `PATCH` supplies an `accessToken` while `INSTAGRAM_TOKEN_ENCRYPTION_KEY` is missing, invalid Base64, or not 32 decoded bytes, THEN `insta-api` shall return `503 Service Unavailable` with `{"error": "..."}` without persisting plaintext or mutating the account.
  - IF `decrypt` receives a malformed envelope, mismatched `keyVersion`, wrong AAD, or bad GCM tag, THEN `InstagramTokenCryptoService` shall throw `TokenDecryptionException` whose message excludes both ciphertext and plaintext.
- **E02-REQ-03 — Instagram account registry CRUD & derived token health (`OKR-2`):**
  - `insta-api` shall expose `GET`, `POST`, `PATCH`, and `DELETE` on `/api/v1/instagram-accounts` (`DEFAULT_TENANT_ID = 1L`, `@CrossOrigin(origins = "*")`), returning `InstagramAccountResponse` sorted by `handle` on list and JSON `400 {"error": "..."}` on malformed UUIDs or validation errors (`404` when absent).
  - `InstagramAccountResponse` shall derive `status` on read: `DISCONNECTED` when stored `DISCONNECTED` or `encrypted_access_token` is null/blank; `EXPIRED` when `tokenExpiresAt < now`; `EXPIRING_SOON` when `now <= tokenExpiresAt <= now + 7d`; otherwise `ACTIVE`.
  - `PATCH /api/v1/instagram-accounts/{id}` shall parse JSON via `JsonNode` so omitted keys remain unchanged while explicit `null` clears `displayName` or `tokenExpiresAt`; non-blank `accessToken` encrypts, updates `token_updated_at`, and sets stored `status = ACTIVE`; `disconnected: true` sets stored `status = DISCONNECTED` and clears `encrypted_access_token` and `token_updated_at`.
  - IF `PATCH` supplies both `disconnected: true` and `accessToken`, OR sets `disconnected: false` without an existing stored token or new `accessToken`, THEN `insta-api` shall return `400 Bad Request` with `{"error": "..."}` (validated before checking the encryption key for `503`).
- **E02-REQ-04 — Account uniqueness & referential delete guard:**
  - IF `POST /api/v1/instagram-accounts` duplicates `(tenant_id, ig_user_id)`, THEN `insta-api` shall return `409 Conflict` with `{"error": "..."}`.
  - IF `DELETE /api/v1/instagram-accounts/{id}` targets an account referenced by any `BrandKit` or any `Job` (terminal or non-terminal, matching `ON DELETE RESTRICT`), THEN `insta-api` shall return `409 Conflict` with `{"error": "..."}` without deleting the row.
- **E02-REQ-05 — Secret redaction & integration setup docs (`INV-2`):**
  - `InstagramAccountResponse` shall expose `tokenConfigured` and `tokenUpdatedAt` and omit raw tokens and any `tokenHint` or suffix.
  - `InstagramAccount` entity `toString()` shall exclude `encryptedAccessToken`.
  - `SecretRedactor` shall replace `access_token=[^&\s"']+` with `access_token=[REDACTED]` for reuse across logs, `job.errorMessage`, SSE events, and API errors.
  - The delivery shall add `docs/multi-account-setup.md` and document `INSTAGRAM_TOKEN_ENCRYPTION_KEY` and `INSTAGRAM_TOKEN_ENCRYPTION_KEY_VERSION` in `.env.example` (with no real credentials).

## Invariants & Boundaries

- Binding invariants: `INV-1` (Secret storage), `INV-2` (Secret redaction), `INV-6` (Legacy carousel preservation), `INV-7` (Future tenant readiness), `MVP INV-5` (graceful startup without key).
- Must not change: Existing `jobs`, `brand_kits`, `carousel_drafts`, `post_insights` API contracts or `GenerationController` behavior (wired in Story `2`). Do not require `INSTAGRAM_TOKEN_ENCRYPTION_KEY` at startup.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E02-REQ-01 | Boot Spring test context on fresh H2 `MODE=PostgreSQL` | Flyway runs `V1` and `V2`; Hibernate `ddl-auto=validate` passes; `jobs.media_format` defaults to `'CAROUSEL'` | Automated Spring Boot test |
| E02-REQ-02 | Round-trip encrypt/decrypt; tamper ciphertext or swap `accountId` AAD; unset/short key on `POST`/`PATCH` | Exact plaintext recovered on match; `TokenDecryptionException` (no secret in message) on tamper/AAD swap; app boots without key; `503` on token write without valid key | Unit + MockMvc tests |
| E02-REQ-03 | `POST` -> `GET` -> `PATCH` (omitted vs `null`, `tokenExpiresAt` at `+5d` / `-1h`, rotate token, disconnect, invalid `disconnected=false`) | `201`/`200` with derived `EXPIRING_SOON`/`EXPIRED`/`DISCONNECTED`/`ACTIVE`; omitted fields preserved; explicit `null` clears; invalid transitions return `400` | MockMvc integration test |
| E02-REQ-04 | Duplicate `(tenant_id, ig_user_id)` on `POST`; `DELETE` referenced by a `BrandKit` or a terminal `Job` | `409 Conflict` with `{"error": "..."}`; row remains intact; unreferenced account returns `204` | MockMvc integration test |
| E02-REQ-05 | Inspect serialized responses, `entity.toString()`, and captured Logback output after passing `access_token=SECRET` | Zero raw tokens, zero `tokenHint`, `encryptedAccessToken` absent from `toString()`, `SecretRedactor` emits `access_token=[REDACTED]` | Unit + Logback appender test |

Verify: Run `.\insta-api\gradlew.bat -p insta-api test` and confirm Flyway `V1`/`V2` validate cleanly and all crypto, registry, `409`/`503`, and Logback redaction tests pass; confirm `docs/multi-account-setup.md` and `.env.example` document both encryption env vars.

## References

- parent — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/epic-multi-account-publishing.md`, section Requirements
- architecture — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/arch-epic-multi-account-publishing/arch-epic-multi-account-publishing.md` (`AD-1`, `AD-2`, `AD-5`, `AD-6`, `AD-7`)
- contract — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/arch-epic-multi-account-publishing/contract.yaml`

## Notes

- **Extra check (risk: high) — Pre-deploy live Postgres schema inspection:** Before deploying `V1`/`V2` against the live PostgreSQL/Supabase database, inspect the live schema (`pg_dump --schema-only` or `\dt+`) to confirm no manual columns or indexes diverge from current JPA entities so `baseline-on-migrate=true` starts cleanly at `V1`.
- Decision: 2026-12-27 — `risk: high`, `hitl: false` (build and H2 tests are fully automated; live Postgres schema check runs before prod deploy).
- CORS / error-advice seam: apply `@CrossOrigin(origins = "*")` and `400 {"error": "..."}` handling on `InstagramAccountController` (or widen `GenerationControllerAdvice`, which is currently scoped to `GenerationController.class`).
