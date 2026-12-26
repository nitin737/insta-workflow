---
title: 'Flyway schema baseline, encrypted account registry, and secret redaction'
type: feature
ticket: 1
created: '2026-12-27'
status: built
baseline_revision: '923f76e3674947da93d09bd383ff4d262c4b83c3'
route: full
route_source: pinned
risk: high
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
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
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** E02-REQ-01, E02-REQ-02, E02-REQ-03, E02-REQ-04, E02-REQ-05, INV-1, INV-2, INV-6, INV-7, MVP INV-5, OKR-2

**Problem:** `insta-api` relies on Hibernate `ddl-auto=update` with no repeatable migrations and a single global `InstagramProperties` account, blocking safe multi-account credential storage, token health monitoring, and secret redaction.

**Approach:** Add Flyway `V1` baseline and additive `V2` multi-account migrations with `ddl-auto=validate`, a JDK AES-GCM `InstagramTokenCryptoService` that boots without a key and fails closed on secret writes, the `/api/v1/instagram-accounts` CRUD registry with derived token health and `409`/`503` guards, `SecretRedactor`, `.env.example` vars, and `docs/multi-account-setup.md`.

## Boundaries & Constraints

**Always:**
- `INV-1` — Encrypt stored access tokens with `AES/GCM/NoPadding`, Base64 32-byte key from `INSTAGRAM_TOKEN_ENCRYPTION_KEY`, `keyVersion` from `INSTAGRAM_TOKEN_ENCRYPTION_KEY_VERSION` (default `"1"`), 12-byte random IV, 128-bit GCM tag, AAD `{tenantId}:{accountId}`, envelope `v1:{keyVersion}:{base64(iv)}:{base64(ciphertext+tag)}`.
- `INV-2` — Omit raw access tokens and any `tokenHint`/suffix from API responses; exclude `encryptedAccessToken` from entity `toString()`; scrub `access_token=[^&\s"']+` to `access_token=[REDACTED]` via `SecretRedactor` (and exclude ciphertext/plaintext from `TokenDecryptionException` messages).
- `INV-6` — Backfill/default `jobs.media_format` to `'CAROUSEL'`; preserve all existing table schemas and API contracts.
- `INV-7` — Persist `tenant_id` (`DEFAULT_TENANT_ID = 1L`) on `instagram_accounts` and keep `tenant_id` mapped on `jobs`.
- `MVP INV-5` — Boot normally when `INSTAGRAM_TOKEN_ENCRYPTION_KEY` is unset; fail closed with `503` on token create/rotate without mutating rows.

**Never:**
- Do not modify existing `BrandKitController`, `GenerationController`, `AnalyticsController`, `InstagramPublisherService`, `PublisherScheduler`, or `docs/specs/automation_spec.md` (deferred to Story `2.2` and `2.3`).
- Do not add multi-key rotation, KMS dependencies, or real credentials in `.env.example` or docs.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|---|---|---|---|---|
| E02-REQ-01 | Fresh H2 boot | `MODE=PostgreSQL`, Flyway enabled, `ddl-auto=validate` | `V1` and `V2` run; schema validates; `jobs.media_format` defaults to `'CAROUSEL'` | Fail fast on schema mismatch |
| E02-REQ-02 | Encrypt/decrypt round-trip | Valid 32-byte key, matching `(tenantId, accountId)` | Exact plaintext recovered; fresh IV per call | No error expected |
| E02-REQ-02 | Tamper / AAD swap / bad envelope / wrong `keyVersion` | Modified ciphertext, different `accountId`, malformed string, or mismatched version | Throws `TokenDecryptionException` | Message excludes ciphertext & plaintext |
| E02-REQ-02 | Missing/invalid key on write | Key unset, bad Base64, or `!= 32` decoded bytes on `POST`/`PATCH` with `accessToken` | App still boots; write returns `503 {"error": "..."}` | No row inserted or mutated |
| E02-REQ-03 | `POST` -> `GET` list -> `GET /{id}` | Valid account payload (`igUserId`, `handle`, `accessToken`, optional `displayName`/`tokenExpiresAt`) | `201` then `200` sorted by `handle` with `tokenConfigured=true`, `tokenUpdatedAt` set, no `tokenHint` | `400` bad UUID/validation; `404` missing |
| E02-REQ-03 | Derived health status | Stored `DISCONNECTED` or blank token; `tokenExpiresAt < now`; `now <= exp <= now + 7d`; else | `DISCONNECTED`; `EXPIRED`; `EXPIRING_SOON`; `ACTIVE` | No error expected |
| E02-REQ-03 | `PATCH` omitted vs `null` | Omit key vs explicit `null` for `displayName` or `tokenExpiresAt` | Omitted unchanged; explicit `null` clears column | `400` on blank `handle`/`accessToken` or bad ISO instant |
| E02-REQ-03 | `PATCH` rotate / disconnect / invalid transitions | Non-blank `accessToken`; `disconnected: true`; both `disconnected: true` + `accessToken`; `disconnected: false` without stored or new token | Rotate encrypts + sets `tokenUpdatedAt` + `ACTIVE`; disconnect clears token + `tokenUpdatedAt` + `DISCONNECTED` | Invalid combos return `400` before key `503` check |
| E02-REQ-04 | Duplicate `(tenant_id, ig_user_id)` | `POST` matching existing tenant+`igUserId` | Existing row unchanged | `409 {"error": "..."}` |
| E02-REQ-04 | Referential `DELETE` guard | Account referenced by any `BrandKit` or any `Job` (terminal or active) vs unreferenced | Referenced row intact; unreferenced returns `204` | `409 {"error": "..."}` |
| E02-REQ-05 | Redaction & logging | `SecretRedactor.redact(...)` on `access_token=SECRET`; inspect response JSON & `entity.toString()` | Emits `access_token=[REDACTED]`; zero raw tokens, `tokenHint`, or `encryptedAccessToken` | No error expected |

</frozen-after-approval>

## Code Map

- `insta-api/build.gradle` -- Spring Boot `4.1.0`; add `spring-boot-starter-flyway` and `flyway-database-postgresql` (BOM-managed). Keep Spring AI snapshot repos intact.
- `insta-api/src/main/resources/application.properties` -- Change `ddl-auto=validate`, add `spring.flyway.*`, `instagram.encryption.key`, `instagram.encryption.key-version`.
- `insta-api/src/test/resources/application.properties` -- Append `;MODE=PostgreSQL` to H2 URL, enable Flyway, set `ddl-auto=validate`, leave encryption key blank by default.
- `insta-api/src/main/java/com/instaworkflow/api/entity/{Job,BrandKitEntity,PostInsight}.java` -- Add `V2` columns (`jobs.brand_kit_id`, `jobs.instagram_account_id`, `jobs.media_format` default `"CAROUSEL"`; `brand_kits.instagram_account_id`; `post_insights.instagram_account_id`). Leave `CarouselDraftEntity` untouched.
- `insta-api/src/main/java/com/instaworkflow/api/repository/{BrandKitRepository,JobRepository}.java` -- Add `existsByInstagramAccountId(UUID)` for `DELETE` guard.
- `insta-api/src/main/java/com/instaworkflow/api/controller/DraftController.java` -- Existing pattern: `@CrossOrigin(origins = "*")`, `DEFAULT_TENANT_ID = 1L`, Jackson 2 `ObjectMapper` (`com.fasterxml.jackson.databind`), `Map.of("error", ...)`.
- `insta-api/src/test/java/com/instaworkflow/api/InstagramPublisherServiceTests.java` -- Reuse Logback `ListAppender<ILoggingEvent>` pattern from `req18`.
- `docs/cloudinary-setup.md` -- Style template for `docs/multi-account-setup.md`.
- `.env.example` -- Document `INSTAGRAM_TOKEN_ENCRYPTION_KEY` and `INSTAGRAM_TOKEN_ENCRYPTION_KEY_VERSION`.

## Tasks & Acceptance

**Execution:**
- [x] `insta-api/build.gradle` -- Add `org.springframework.boot:spring-boot-starter-flyway` and `org.flywaydb:flyway-database-postgresql` -- Enable Spring Boot 4.1.0 modular Flyway auto-config.
- [x] `insta-api/src/main/resources/db/migration/V1__baseline_existing_schema.sql` -- Create `CREATE TABLE IF NOT EXISTS` baseline for `jobs`, `job_image_urls`, `brand_kits`, `carousel_drafts`, `post_insights` matching live JPA column names/types/indexes -- Repeatable schema baseline for fresh DBs and H2.
- [x] `insta-api/src/main/resources/db/migration/V2__multi_account_publishing.sql` -- Create `instagram_accounts` (`tenant_id`, `uk_ig_accounts_tenant_ig_user`, `idx_ig_accounts_tenant_id`) and alter `brand_kits`, `jobs` (`media_format NOT NULL DEFAULT 'CAROUSEL'`), and `post_insights` with `ON DELETE RESTRICT` FKs and indexes -- Additive E02 schema.
- [x] `insta-api/src/main/resources/application.properties` & `insta-api/src/test/resources/application.properties` -- Set `ddl-auto=validate`, `spring.flyway.enabled=true`, `baseline-on-migrate=true`, `baseline-version=1`, H2 `;MODE=PostgreSQL`, and `instagram.encryption.{key,key-version}` -- Activate Flyway validation and key config.
- [x] `insta-api/src/main/java/com/instaworkflow/api/entity/{Job,BrandKitEntity,PostInsight}.java` & `repository/{BrandKitRepository,JobRepository}.java` -- Map V2 columns (default `Job.mediaFormat = "CAROUSEL"` + `@PrePersist` guard) and add `existsByInstagramAccountId(UUID)` -- Keep Hibernate validation green and power delete guard.
- [x] `insta-api/src/main/java/com/instaworkflow/api/entity/InstagramAccount.java`, `InstagramAccountStoredStatus.java`, `InstagramAccountDerivedStatus.java`, `repository/InstagramAccountRepository.java` -- Add account entity (assigned `UUID` id before encrypt; explicit `toString()` excluding `encryptedAccessToken`) and repository (`findByTenantIdOrderByHandleAsc`, `findByIdAndTenantId`, `existsByTenantIdAndIgUserId`).
- [x] `insta-api/src/main/java/com/instaworkflow/api/service/{InstagramTokenCryptoService,SecretRedactor,EncryptionKeyUnavailableException,TokenDecryptionException}.java` -- Implement versioned AES-GCM crypto with lazy key validation and `SecretRedactor` regex helper -- Satisfy `INV-1`, `INV-2`, `MVP INV-5`.
- [x] `insta-api/src/main/java/com/instaworkflow/api/dto/{CreateInstagramAccountRequest,InstagramAccountResponse}.java`, `service/InstagramAccountService.java`, `controller/InstagramAccountController.java` -- Implement `/api/v1/instagram-accounts` (`@CrossOrigin(origins = "*")`), `String rawBody` + Jackson 2 `JsonNode` `PATCH`, validation-before-`503` ordering, derived status, `409` uniqueness/delete guards, and local `@ExceptionHandler` for bad UUID/JSON returning `400 {"error": "..."}` -- Complete registry API.
- [x] `.env.example` & `docs/multi-account-setup.md` -- Document `INSTAGRAM_TOKEN_ENCRYPTION_KEY`, `INSTAGRAM_TOKEN_ENCRYPTION_KEY_VERSION`, Flyway baseline & pre-deploy Postgres inspection note, endpoints, and redaction.
- [x] `insta-api/src/test/java/com/instaworkflow/api/{InstagramTokenCryptoServiceTests,SecretRedactorTests,InstagramAccountControllerTests}.java` -- Add unit, MockMvc, Flyway default-value, and Logback `ListAppender` tests covering every row of the I/O & Edge-Case Matrix.

**Acceptance Criteria:**
- E02-REQ-01: WHEN `insta-api` boots against a fresh H2 `MODE=PostgreSQL` database, Flyway shall apply `V1` and `V2` and Hibernate `ddl-auto=validate` shall succeed with `jobs.media_format` defaulting to `'CAROUSEL'`.
- E02-REQ-02: WHEN `INSTAGRAM_TOKEN_ENCRYPTION_KEY` is unset, `insta-api` shall start normally and reject token-writing `POST`/`PATCH` calls with `503 {"error": "..."}` without mutating data.
- E02-REQ-03: WHEN `PATCH` updates an account, omitted keys shall stay unchanged, explicit `null` shall clear `displayName`/`tokenExpiresAt`, and invalid disconnect/reactivation combinations shall return `400 {"error": "..."}` before checking the encryption key.
- E02-REQ-04: WHEN `POST` duplicates `(tenant_id, ig_user_id)` or `DELETE` targets an account referenced by any `BrandKit` or `Job`, `insta-api` shall return `409 {"error": "..."}` and leave rows intact.
- E02-REQ-05: WHEN responses are serialized, `InstagramAccount.toString()` is invoked, or logs emit `access_token=SECRET` passed through `SecretRedactor`, zero raw tokens, `tokenHint` fields, or `encryptedAccessToken` values shall appear.

## Implementation Notes

- Replaced `TIMESTAMPTZ` with standard SQL `TIMESTAMP WITH TIME ZONE` in both `V1__baseline_existing_schema.sql` and `V2__multi_account_publishing.sql` because H2 `MODE=PostgreSQL` rejected `TIMESTAMPTZ` (`SQL State HY004`).
- Added `InstagramAccountKeyedWebMvcTests.java` to exercise `POST 201`, `GET 200`, and `PATCH 200` through the full Spring Boot `4.1.0` `WebApplicationContext` and Jackson 3 MVC converter pipeline.
- Forwarded `INSTAGRAM_TOKEN_ENCRYPTION_KEY` and `INSTAGRAM_TOKEN_ENCRYPTION_KEY_VERSION` in `docker-compose.yml` under `insta-api.environment` alongside existing Instagram env vars.
- Verified with `.\gradlew.bat -p insta-api test`: **123 tests, 0 failures, 0 errors, 0 skipped**.
- Pre-deploy reminder (`risk: high`): inspect the live PostgreSQL/Supabase schema (`pg_dump --schema-only` or `\dt+`) before deploying `V1`/`V2` with `baseline-on-migrate=true`.

## Plan Change Log

## Review Triage Log

Pass 1 (`quick` lens) — Verdicts: `0 high / 2 medium / 4 low / 0 false / 0 maybe-false` (all 6 patched and re-verified).

| Finding | Verdict | Route | Evidence & Action |
|---|---|---|---|
| `InstagramTokenCryptoService.decrypt()` checked `keyVersion` before `resolveKey()` | `low` | `patch` | Reversed order vs `encrypt()`; moved `resolveKey()` before the version check and added `decryptValidatesKeyAndKeyVersionBeforeVersionMismatch`. |
| `InstagramAccountController.objectMapper` allowed trailing tokens on `PATCH` | `low` | `patch` | Jackson 2 disables `FAIL_ON_TRAILING_TOKENS` by default; enabled it and added trailing-garbage `400` test in `InstagramAccountControllerTests`. |
| `InstagramAccountService.parseRequiredInstant()` rejected offset ISO-8601 timestamps | `low` | `patch` | `Instant.parse` rejects `+05:30`/`+00:00` offsets despite `format: date-time` and `TIMESTAMP WITH TIME ZONE`; switched to `OffsetDateTime.parse(...).toInstant()` and added `+05:30` test. |
| `Job.ensureMediaFormatDefault()` only ran on `@PrePersist` | `low` | `patch` | Updating an existing `Job` with null/blank `mediaFormat` could hit `NOT NULL` failure; added `@PreUpdate` and verified via save-then-update test. |
| `docker-compose.yml` omitted `INSTAGRAM_TOKEN_ENCRYPTION_KEY{,_VERSION}` | `medium` | `patch` | Shell/CI env overrides would not forward to `insta-api`; added both variables with empty/`1` defaults under `insta-api.environment`. |
| `InstagramAccountControllerTests` lacked bad-key HTTP `503` checks and full-WAC keyed MVC coverage | `medium` | `patch` | Added bad-Base64 & short-key HTTP `503` checks in `InstagramAccountControllerTests` and new `InstagramAccountKeyedWebMvcTests` exercising full `WebApplicationContext` `POST`/`GET`/`PATCH`. |

## Design Notes

- **Pre-assigned UUID for AAD binding:** `InstagramAccount.id` is assigned via `UUID.randomUUID()` before `cryptoService.encrypt(token, DEFAULT_TENANT_ID, id)` so AAD `{tenantId}:{accountId}` matches on the single `INSERT` without saving plaintext first.
- **Jackson 2 `String` body parsing on `PATCH`:** Spring Boot `4.1.0` defaults MVC converters to Jackson 3 (`tools.jackson.*`), while `insta-api` already uses Jackson 2 (`com.fasterxml.jackson.databind.ObjectMapper`). Parsing `@RequestBody(required = false) String rawBody` with `ObjectMapper.readTree(...)` avoids converter mismatches while distinguishing omitted keys (`!node.has(k)`) from explicit `null` (`node.get(k).isNull()`).
- **Local controller exception handlers:** Keeping `@ExceptionHandler` for `MethodArgumentTypeMismatchException` and `HttpMessageNotReadableException` on `InstagramAccountController` avoids widening `GenerationControllerAdvice` (preserves Story `2.2` boundary).
- **Pre-deploy risk check (`risk: high`):** Before applying `V1`/`V2` to live PostgreSQL/Supabase, inspect the live schema (`pg_dump --schema-only` or `\dt+`) to confirm no drift from current JPA entities before `baseline-on-migrate=true`.

## Verification

**Commands:**
- `.\insta-api\gradlew.bat -p insta-api test` -- expected: Exit `0`; Flyway `V1`/`V2` + Hibernate `ddl-auto=validate` pass, all existing and new crypto, registry, `409`/`503`, and Logback redaction tests pass.

**Manual checks (if no CLI):**
- Inspect `.env.example` and `docs/multi-account-setup.md` to confirm both `INSTAGRAM_TOKEN_ENCRYPTION_KEY` and `INSTAGRAM_TOKEN_ENCRYPTION_KEY_VERSION` are documented with no real secrets.
