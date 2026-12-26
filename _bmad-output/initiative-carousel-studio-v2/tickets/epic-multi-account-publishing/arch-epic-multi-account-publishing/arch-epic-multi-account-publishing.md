---
title: "E02 — Multi-Account Publishing & Brand Kit Routing: Epic Technical Design"
template: arch-epic
version: 1.0.0
status: final
created: "2026-12-26"
updated: "2026-12-26"
sources:
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/epic-multi-account-publishing.md
  - _bmad-output/initiative-carousel-studio-v2/prd-carousel-studio-v2.md
  - _bmad-output/initiative-carousel-studio-mvp/initiative-carousel-studio-mvp.md
  - docs/specs/automation_spec.md
  - insta-api/build.gradle
  - insta-api/src/main/resources/application.properties
  - insta-api/src/test/resources/application.properties
  - insta-api/src/main/java/com/instaworkflow/api/entity/Job.java
  - insta-api/src/main/java/com/instaworkflow/api/entity/BrandKitEntity.java
  - insta-api/src/main/java/com/instaworkflow/api/entity/CarouselDraftEntity.java
  - insta-api/src/main/java/com/instaworkflow/api/entity/PostInsight.java
  - insta-api/src/main/java/com/instaworkflow/api/config/InstagramProperties.java
  - insta-api/src/main/java/com/instaworkflow/api/controller/BrandKitController.java
  - insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java
  - insta-api/src/main/java/com/instaworkflow/api/controller/GenerationControllerAdvice.java
  - insta-api/src/main/java/com/instaworkflow/api/controller/AnalyticsController.java
  - insta-api/src/main/java/com/instaworkflow/api/dto/GenerationRequest.java
  - insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/InstagramPublisherService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/PublisherScheduler.java
  - insta-api/src/main/java/com/instaworkflow/api/service/AnalyticsService.java
  - insta-api/src/main/java/com/instaworkflow/api/repository/JobRepository.java
  - insta-api/src/main/java/com/instaworkflow/api/repository/PostInsightRepository.java
  - insta-api/src/test/java/com/instaworkflow/api/InstagramPublisherServiceTests.java
---

# E02 — Multi-Account Publishing & Brand Kit Routing: Epic Technical Design

## Table of Contents

- [Context and inherited spine](#context-and-inherited-spine) — Owned `CAP-2`, `OKR-2`, `INV-1`–`INV-7`, inherited `MVP INV-1/2/5`, and inline architectural boundary.
- [Codebase grounding](#codebase-grounding) — Live `insta-api` modules, existing unscoped queries, and test hazards verified against source.
- [Story seam contracts](#story-seam-contracts) — Account registry REST API, additive DTO changes, precedence/state rules, and Java seams ([contract.yaml](./contract.yaml)).
- [Data schema and migrations](#data-schema-and-migrations) — `instagram_accounts` table, additive columns, ER diagram, and Flyway `V1`/`V2` plan.
- [Component and state flows](#component-and-state-flows) — Publish resolution sequence, exception handling, derived token health, and per-account analytics.
- [Invariants and decisions](#invariants-and-decisions) — Epic-local `AD-1`–`AD-7` bound to `OKR-2` and all invariants.
- [Stack](#stack) — Spring Boot `4.1.0` Flyway starter split; JDK `21` stdlib crypto.
- [Spine impact and deferred](#spine-impact-and-deferred) — Required docs, spec updates, and per-story details deferred to `bmad-agent-dev`.
- [Open questions](#open-questions) — Pre-production live-schema baseline check.

## Context and inherited spine

This epic implements **multi-account publishing and Brand Kit routing (`CAP-2`)** in [epic-multi-account-publishing.md](../epic-multi-account-publishing.md), targeting [prd-carousel-studio-v2.md](../../../prd-carousel-studio-v2.md#okrs) `OKR-2`:

- **Passable:** `>= 2` Brand Kits routed to distinct Instagram accounts (dry-run or live) with `0` cross-account misroutes.
- **Good:** Per-account schedule filtering in `/queue`, per-account breakdown in `/insights`, and automatic `EXPIRING_SOON` alert (`now <= tokenExpiresAt <= now + 7d`).
- **Excellent:** Add or rotate a connected Instagram account from Studio with zero server restarts.

**Binding invariants (inherited verbatim):**
- From [prd-carousel-studio-v2.md](../../../prd-carousel-studio-v2.md#invariants):
  - Secret storage (`INV-1`) — AES-GCM encrypted DB column with Base64 32-byte master key from `INSTAGRAM_TOKEN_ENCRYPTION_KEY` (`OQ-1` resolved 2026-12-26).
  - Secret redaction (`INV-2`) — omit raw Instagram access tokens and token suffixes from every API response, error payload, SSE event, `job.errorMessage`, and log entry.
  - Browser credential boundary (`INV-3`) — `carousel-maker-ui` never persists Instagram access tokens, app secrets, or encryption keys in `IndexedDB`, `localStorage`, or client bundles.
  - Account-routed publishing (`INV-4`) — linked jobs strictly use their account's credentials and fail with `PUBLISH_FAILED` when unavailable; never fall back to global env creds.
  - Dry-run safety across formats (`INV-5`) — while `INSTAGRAM_DRY_RUN=true`, validate media URLs, payloads, and account resolution without calling Meta `media_publish`.
  - Legacy carousel preservation (`INV-6`) — unlinked legacy jobs (`brandKitId` and `instagramAccountId` both null) keep using global `InstagramProperties` and `CAROUSEL` default.
  - Future tenant readiness (`INV-7`) — persist `tenant_id` (`DEFAULT_TENANT_ID = 1L`) on `instagram_accounts` and extended `jobs` rows.
- From [initiative-carousel-studio-mvp.md](../../../initiative-carousel-studio-mvp/initiative-carousel-studio-mvp.md#invariants):
  - Existing Studio & API compatibility (`MVP INV-1`), Export fidelity (`MVP INV-2`), and Graceful backend degradation (`MVP INV-5`).

**No parent `arch-spine` exists.** Inline baseline paradigm: modular monolith Spring Boot `4.1.0` (`insta-api`, JDK `21`, port `8081`) backed by PostgreSQL (`H2` in tests), paired with React `19` + Vite `8` (`carousel-maker-ui`). `auth-service` (`:8083`) remains decoupled during `v2`.

## Codebase grounding

Verified live files in `insta-api`:

| Module | Current State | E02 Touch Point / Hazard |
| --- | --- | --- |
| [build.gradle](../../../../insta-api/build.gradle) | Spring Boot `4.1.0`, JPA, Postgres, H2; no Flyway/Liquibase, no extra crypto lib | Add `spring-boot-starter-flyway` + `flyway-database-postgresql` |
| [application.properties](../../../../insta-api/src/main/resources/application.properties) | `ddl-auto=update`, `PostgreSQLDialect`, global `instagram.*` | Set `ddl-auto=validate`, `spring.flyway.enabled=true`, `baseline-on-migrate=true`, `baseline-version=1`, `instagram.encryption.key`, `instagram.encryption.key-version` |
| [test application.properties](../../../../insta-api/src/test/resources/application.properties) | `jdbc:h2:mem:testdb;DB_CLOSE_DELAY=-1`, `H2Dialect` | Add `;MODE=PostgreSQL` to H2 URL, keep `spring.flyway.enabled=true`, set `ddl-auto=validate` |
| [Job.java](../../../../insta-api/src/main/java/com/instaworkflow/api/entity/Job.java) | Table `jobs`; `tenant_id` is currently nullable | Add `brand_kit_id`, `instagram_account_id`, `media_format` (default `'CAROUSEL'`) |
| [BrandKitEntity.java](../../../../insta-api/src/main/java/com/instaworkflow/api/entity/BrandKitEntity.java) | Table `brand_kits` (`id VARCHAR(128)`, `tenant_id`) | Add nullable `instagram_account_id UUID` |
| [CarouselDraftEntity.java](../../../../insta-api/src/main/java/com/instaworkflow/api/entity/CarouselDraftEntity.java) | Table `carousel_drafts` (`id VARCHAR(128)`, `tenant_id`, `brand_kit_id`) | Unchanged; captured in `V1` |
| [PostInsight.java](../../../../insta-api/src/main/java/com/instaworkflow/api/entity/PostInsight.java) | Table `post_insights`; no `tenant_id` column | Add nullable `instagram_account_id UUID` |
| [BrandKitController.java](../../../../insta-api/src/main/java/com/instaworkflow/api/controller/BrandKitController.java) | `PUT /api/v1/brand-kits/{id}` uses Java `record BrandKitUpsertRequest` | Accept `JsonNode` so omitted `instagramAccountId` preserves binding while explicit `null` clears it |
| [GenerationController.java](../../../../insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java) | `listJobs()` calls unscoped `findTop20ByOrderByCreatedAtDesc()` / `findInDateRange()` | Add optional `instagramAccountId` query filter; expose `brandKitId`, `instagramAccountId`, `mediaFormat` in `CarouselResponse` |
| [GenerationControllerAdvice.java](../../../../insta-api/src/main/java/com/instaworkflow/api/controller/GenerationControllerAdvice.java) | Scoped to `assignableTypes = GenerationController.class` | Add `@CrossOrigin(origins = "*")` and `400 {"error": "..."}` handling on `InstagramAccountController` (or widen advice) |
| [GenerationRequest.java](../../../../insta-api/src/main/java/com/instaworkflow/api/dto/GenerationRequest.java) & [GenerationService.java](../../../../insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java) | Accepts `deckFormat`/`slideCount`; creates/uploads `Job` | Add optional `brandKitId`, `instagramAccountId`, `mediaFormat`; validate and snapshot `instagramAccountId` at creation |
| [AnalyticsController.java](../../../../insta-api/src/main/java/com/instaworkflow/api/controller/AnalyticsController.java) | `POST /insights` binds directly to JPA entity `PostInsight` | Switch `POST /insights` to `CreatePostInsightRequest` DTO; add optional `instagramAccountId` query param on `GET /summary` |
| [InstagramPublisherService.java](../../../../insta-api/src/main/java/com/instaworkflow/api/service/InstagramPublisherService.java) | Passes `access_token` as URL query param (L191, 232, 255, 275); `warnIfTokenError` hardcodes `INSTAGRAM_ACCESS_TOKEN` (L307) | Resolve via `InstagramCredentialResolver`; strip `access_token=` from all exception messages/logs; tailor token-expiry warning to account handle vs. global env |
| [PublisherScheduler.java](../../../../insta-api/src/main/java/com/instaworkflow/api/service/PublisherScheduler.java) | Rethrows `IllegalStateException` when `throwIfAlreadyClaimed && status == APPROVED` (L74–77); stores raw `e.getMessage()` | Catch `AccountCredentialException` (subclass of `RuntimeException`, not `IllegalStateException`) before conflict handler and mark `PUBLISH_FAILED` with redacted message |
| [InstagramPublisherServiceTests.java](../../../../insta-api/src/test/java/com/instaworkflow/api/InstagramPublisherServiceTests.java) | `req05_dryRunSkipsMetaCallsAndSchedulerLeavesJobApproved` asserts dry-run passes with blank global creds | Keep blank global creds valid during `dryRun=true` for unlinked legacy jobs while failing closed for linked jobs |
| [AnalyticsService.java](../../../../insta-api/src/main/java/com/instaworkflow/api/service/AnalyticsService.java) | Uses global token (L139 URL param, L169 raw warning); `recommendNextPillar()` calls unscoped `insightRepository.findAll()` | Resolve token per job independently; redact `access_token=` in warnings; scope `recommendNextPillar()` when `instagramAccountId` filter is supplied |
| [JobRepository.java](../../../../insta-api/src/main/java/com/instaworkflow/api/repository/JobRepository.java) & [PostInsightRepository.java](../../../../insta-api/src/main/java/com/instaworkflow/api/repository/PostInsightRepository.java) | `JobRepository` has `findReadyToPublish`/`findByStatus` unscoped; `PostInsightRepository` has `findByJobId` only | Add `instagramAccountId` filter queries for `/queue` and `/insights` |

## Story seam contracts

Canonical machine-readable API contract emitted beside this document at [contract.yaml](./contract.yaml).

### 1. Instagram Account Registry API (`/api/v1/instagram-accounts`, `DEFAULT_TENANT_ID = 1L`, `@CrossOrigin(origins = "*")`)

| Method & Path | Request Payload | Response (`200`/`201`/`204`) | Error Contract |
| --- | --- | --- | --- |
| `GET /api/v1/instagram-accounts` | — | `InstagramAccountResponse[]` (sorted by `handle`) | — |
| `GET /api/v1/instagram-accounts/{id}` | — | `InstagramAccountResponse` | `400` bad UUID; `404` `{"error": "..."}` |
| `POST /api/v1/instagram-accounts` | `{ igUserId, handle, displayName?, accessToken, tokenExpiresAt? }` | `201 Created` `InstagramAccountResponse` | `400` validation; `409` duplicate `(tenant_id, ig_user_id)`; `503` missing/invalid master key |
| `PATCH /api/v1/instagram-accounts/{id}` | `JsonNode` supporting `{ handle?, displayName?, accessToken?, tokenExpiresAt?, disconnected? }` | `200 OK` `InstagramAccountResponse` | `400`/`404`; `503` if rotating `accessToken` with missing/invalid master key |
| `DELETE /api/v1/instagram-accounts/{id}` | — | `204 No Content` | `404`; `409` if referenced by **any** `BrandKit` or **any** `Job` (terminal or non-terminal, matching `ON DELETE RESTRICT`) |

**`PATCH` state transition rules:**
- `JsonNode.has("field")` distinguishes omitted keys (leave unchanged) from explicit `null` (clear nullable `displayName` or `tokenExpiresAt`).
- Providing non-blank `accessToken` encrypts the token, updates `token_updated_at`, and sets stored `status = ACTIVE` (reactivating a `DISCONNECTED` account).
- `disconnected: true` sets stored `status = DISCONNECTED` and clears `encrypted_access_token = null` and `token_updated_at = null`.
- `disconnected: false` without a stored `encrypted_access_token` or a new `accessToken` in the same request returns `400 Bad Request`.
- Supplying both `disconnected: true` and `accessToken` in one request returns `400 Bad Request`.
- Use `PATCH { disconnected: true }` to retire accounts that already have historical `jobs`.

**`InstagramAccountResponse` (zero secrets — `INV-2`):**
- `id` (`UUID`), `tenantId` (`long`), `igUserId` (`string`), `handle` (`string`), `displayName` (`string | null`)
- `status`: `"ACTIVE" | "EXPIRING_SOON" | "EXPIRED" | "DISCONNECTED"`
- `tokenExpiresAt` (`ISO-8601 instant | null`), `tokenUpdatedAt` (`ISO-8601 instant | null`), `tokenConfigured` (`boolean`)
- `createdAt`, `updatedAt` (`ISO-8601 instant`)
- Omit any `tokenHint` or partial token suffix.

### 2. Additive contracts on existing endpoints

- **`BrandKitController` (`GET`/`PUT /api/v1/brand-kits/{id}`):**
  - Response includes `instagramAccountId` (`UUID | null`).
  - `PUT` accepts `JsonNode` (validating existing fields identically): if `instagramAccountId` key is **absent**, preserve the existing binding; if explicitly `null`, clear the binding; if non-null UUID, verify row exists for `DEFAULT_TENANT_ID` (else `400` `{"error": "..."}`).
- **`GenerationController` (`POST /api/v1/carousels`, `POST /api/v1/carousels/upload`, `GET /api/v1/carousels`):**
  - Requests accept optional `brandKitId` (`string`), `instagramAccountId` (`UUID`), and `mediaFormat` (`"CAROUSEL"` only in `E02`; reject reserved `"SINGLE_IMAGE"`, `"STORY"`, `"REEL"`, or unknown values with `400` `{"error": "..."}` until `E03`/`E04`).
  - Precedence & validation at job creation/upload:
    1. Reject any nonexistent explicit `brandKitId` or `instagramAccountId` (under `DEFAULT_TENANT_ID`) with `400` `{"error": "..."}`.
    2. If both a **linked** `brandKitId` (Account A) and a different explicit `instagramAccountId` (Account B) are supplied, reject with `400` `{"error": "..."}`.
    3. If `brandKitId` is unlinked and explicit `instagramAccountId` is provided, snapshot explicit `instagramAccountId`.
    4. If `brandKitId` is linked and `instagramAccountId` is omitted, snapshot `brand_kit.instagram_account_id`.
    5. If `brandKitId` is valid and **unlinked** and `instagramAccountId` is omitted, persist the `Job` and run generation/render with `job.instagramAccountId = null`; publish fails closed with `PUBLISH_FAILED` (`INV-4`).
  - `GET /api/v1/carousels` accepts optional `?instagramAccountId=<uuid>` filter (combinable with `from`/`to`; return `400` on malformed UUID).
  - `CarouselResponse` adds `brandKitId`, `instagramAccountId`, and `mediaFormat` (defaulting `null` rows to `"CAROUSEL"`).
- **`AnalyticsController` (`GET /api/v1/analytics/summary`, `POST /api/v1/analytics/insights`):**
  - `GET /api/v1/analytics/summary` accepts optional `?instagramAccountId=<uuid>` to scope `totalSamples`, pillar/tone maps, and `recommendedPillar` (`AnalyticsService.recommendNextPillar(candidates, instagramAccountId)`).
  - `POST /api/v1/analytics/insights` accepts `CreatePostInsightRequest` DTO (replaces direct JPA entity binding). If both `jobId` and `instagramAccountId` are supplied and the job belongs to a different account, return `400` `{"error": "..."}`. If `instagramAccountId` is omitted and `jobId` has one, copy `job.instagramAccountId`.

### 3. Internal Java seams

- `InstagramTokenCryptoService`:
  - `encrypt(String plaintext, long tenantId, UUID accountId) -> String` (`v1:<keyVersion>:<base64(iv)>:<base64(ct+tag)>`).
  - `decrypt(String envelope, long tenantId, UUID accountId) -> String`.
  - Reads `instagram.encryption.key` (`INSTAGRAM_TOKEN_ENCRYPTION_KEY`, Base64-encoded exact 32 decoded bytes) and `instagram.encryption.key-version` (`INSTAGRAM_TOKEN_ENCRYPTION_KEY_VERSION`, default `"1"`). Single active key in `E02`.
  - Throws `EncryptionKeyUnavailableException` when the key is missing, invalid Base64, or not 32 decoded bytes.
  - Throws `TokenDecryptionException` on malformed envelope, `keyVersion` mismatch, or `AEADBadTagException` (message never contains ciphertext or plaintext).
- `InstagramCredentialResolver`:
  - `resolveForJob(Job job, boolean dryRun) -> ResolvedCredentials(String igUserId, String accessToken, UUID accountIdOrNull, String handleOrLabel, boolean isGlobalFallback)`
  - Throws `AccountCredentialException` (extends `RuntimeException`, **not** `IllegalStateException`) on any linked-account credential failure.
- `SecretRedactor`:
  - Single helper replacing `access_token=[^&\s"']+` with `access_token=[REDACTED]` before logging, storing `job.errorMessage`, or emitting SSE events.

## Data schema and migrations

```mermaid
erDiagram
    INSTAGRAM_ACCOUNTS ||--o{ BRAND_KITS : "routes for"
    INSTAGRAM_ACCOUNTS ||--o{ JOBS : "snapshotted onto"
    BRAND_KITS ||--o{ JOBS : "styles"
    INSTAGRAM_ACCOUNTS ||--o{ POST_INSIGHTS : "scopes"
    JOBS ||--o{ POST_INSIGHTS : "measured by"
```

### Flyway migration sequence (`insta-api/src/main/resources/db/migration/`)

1. **`V1__baseline_existing_schema.sql`** — Creates pre-E02 tables (`jobs`, `job_image_urls`, `brand_kits`, `carousel_drafts`, `post_insights`) using `CREATE TABLE IF NOT EXISTS` matching live JPA mappings so fresh databases and H2 test runs build from scratch.
   - **Existing `ddl-auto=update` Postgres/Supabase databases:** Set `spring.flyway.enabled=true`, `spring.flyway.baseline-on-migrate=true`, and `spring.flyway.baseline-version=1` so existing databases skip `V1` and run only `V2+`.
2. **`V2__multi_account_publishing.sql`** — Additive E02 migration:
   - Creates `instagram_accounts`:
     - `id UUID PRIMARY KEY`
     - `tenant_id BIGINT NOT NULL`
     - `ig_user_id VARCHAR(128) NOT NULL`
     - `handle VARCHAR(128) NOT NULL`
     - `display_name VARCHAR(255)`
     - `encrypted_access_token TEXT` (envelope `v1:<keyVersion>:<iv>:<ct+tag>`; nullable when `DISCONNECTED`)
     - `token_expires_at TIMESTAMPTZ`
     - `token_updated_at TIMESTAMPTZ`
     - `status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE'` (`ACTIVE` | `DISCONNECTED`)
     - `created_at TIMESTAMPTZ NOT NULL`
     - `updated_at TIMESTAMPTZ NOT NULL`
     - `CONSTRAINT uk_ig_accounts_tenant_ig_user UNIQUE (tenant_id, ig_user_id)`
     - `CREATE INDEX idx_ig_accounts_tenant_id ON instagram_accounts (tenant_id)`
   - Alters `brand_kits`:
     - `ADD COLUMN instagram_account_id UUID REFERENCES instagram_accounts(id) ON DELETE RESTRICT`
     - `CREATE INDEX idx_brand_kits_ig_account ON brand_kits (instagram_account_id)`
   - Alters `jobs`:
     - `ADD COLUMN brand_kit_id VARCHAR(128)`
     - `ADD COLUMN instagram_account_id UUID REFERENCES instagram_accounts(id) ON DELETE RESTRICT`
     - `ADD COLUMN media_format VARCHAR(32) NOT NULL DEFAULT 'CAROUSEL'` (backfills existing rows; satisfies `INV-6` and prepares `E03`/`E04`)
     - `CREATE INDEX idx_jobs_brand_kit_id ON jobs (brand_kit_id)`
     - `CREATE INDEX idx_jobs_ig_account_id ON jobs (instagram_account_id)`
   - Alters `post_insights`:
     - `ADD COLUMN instagram_account_id UUID` (nullable; historical rows remain unscoped)
     - `CREATE INDEX idx_post_insights_ig_account_id ON post_insights (instagram_account_id)`

### Rollback & H2 test compatibility

- **Rollback safety:** Every `V2` change is additive (`CREATE TABLE` + `ADD COLUMN` nullable or defaulted to `'CAROUSEL'`). Pre-E02 binaries ignore new columns safely; rollback reverts application code without dropping data.
- **SQL portability:** Write `V1`/`V2` for both PostgreSQL and H2 `MODE=PostgreSQL` (`jdbc:h2:mem:testdb;MODE=PostgreSQL;DB_CLOSE_DELAY=-1`) so `./gradlew test` executes real Flyway migrations on every run.
- **JPA setting:** Set `spring.jpa.hibernate.ddl-auto=validate` in both `src/main/resources/application.properties` and `src/test/resources/application.properties`.

## Component and state flows

```mermaid
sequenceDiagram
    participant Sched as PublisherScheduler
    participant Pub as InstagramPublisherService
    participant Res as InstagramCredentialResolver
    participant Crypto as InstagramTokenCryptoService
    participant DB as PostgreSQL
    participant Meta as Meta Graph API

    Sched->>Pub: publishCarousel(job)
    Pub->>Pub: validateHttpsImageUrls(job) & buildFullCaption(job)
    Pub->>Res: resolveForJob(job, dryRun)
    alt job.instagramAccountId != null
        Res->>DB: findByIdAndTenantId(accountId, tenantId)
        Res->>Crypto: decrypt(encrypted_access_token, tenantId, accountId)
        Note over Res,Crypto: Missing/DISCONNECTED/expired/decrypt error -> AccountCredentialException (even in dryRun)
    else job.brandKitId != null
        Res->>DB: findBrandKit(brandKitId, tenantId)
        alt kit linked to account
            Res->>DB: findAccount(kit.instagramAccountId, tenantId)
            Res->>Crypto: decrypt(...)
        else kit missing or unlinked
            Note over Res: AccountCredentialException (INV-4, no global fallback)
        end
    else both null (legacy unlinked job)
        Res->>Res: use InstagramProperties (blank creds allowed only when dryRun=true)
    end
    alt dryRun == true (INV-5)
        Pub-->>Sched: log validated payload & skip media_publish
    else dryRun == false
        Pub->>Meta: create containers / poll / media_publish (account token)
        Meta-->>Pub: mediaId
        Pub-->>Sched: PUBLISHED
    end
```

**Scheduler exception rule:** `PublisherScheduler.publishJob` catches `AccountCredentialException` **before** the `IllegalStateException` conflict branch, redacts the message via `SecretRedactor`, saves `job.errorMessage`, transitions the job to `PUBLISH_FAILED` (including during `dryRun=true` for broken linked accounts), and emits an SSE update.

### Derived `InstagramAccount` status rules (computed on read)

| Stored `status` | Condition | Derived API `status` | Eligible to publish? |
| --- | --- | --- | --- |
| `DISCONNECTED` | Any | `DISCONNECTED` | No (`PUBLISH_FAILED`) |
| `ACTIVE` | `encrypted_access_token == null` or blank | `DISCONNECTED` | No (`PUBLISH_FAILED`) |
| `ACTIVE` | `token_expires_at != null && token_expires_at < now` | `EXPIRED` | No (`PUBLISH_FAILED`) |
| `ACTIVE` | `token_expires_at != null && now <= token_expires_at <= now + 7d` | `EXPIRING_SOON` | Yes (with UI alert) |
| `ACTIVE` | Otherwise | `ACTIVE` | Yes |

### Per-account analytics isolation

- `AnalyticsService.collectInsightsForPublishedJobs()` iterates published jobs with non-null `instagramMediaId`, resolves each job's token via `InstagramCredentialResolver.resolveForJob(job, false)` inside a per-job `try/catch`, logs a redacted warning on failure (never mentioning `INSTAGRAM_ACCESS_TOKEN` for DB-backed accounts), and continues polling remaining accounts (`OKR-2`).
- New `PostInsight` rows copy `job.instagramAccountId`.
- `AnalyticsService.recommendNextPillar(candidates, instagramAccountId)` filters rows by `instagramAccountId` when non-null.

## Invariants and decisions

### AD-1 — Versioned AES-GCM envelope with row-bound AAD `[ADOPTED]`
- **Binds:** `INV-1`, `OKR-2` (Excellent)
- **Prevents:** Plaintext token storage, nonce reuse, and cross-account/cross-tenant ciphertext replay.
- **Rule:** `InstagramTokenCryptoService` shall encrypt every stored access token with JDK `AES/GCM/NoPadding`, a 256-bit key Base64-decoded from `INSTAGRAM_TOKEN_ENCRYPTION_KEY` (`instagram.encryption.key`), version tag from `INSTAGRAM_TOKEN_ENCRYPTION_KEY_VERSION` (`instagram.encryption.key-version`, default `"1"`), a fresh 12-byte `SecureRandom` IV per write, a 128-bit GCM tag, AAD equal to `tenantId + ":" + accountId`, and envelope format `v1:<keyVersion>:<base64(iv)>:<base64(ciphertext+tag)>`.
- **Why:** Uses JDK `21` stdlib with zero external KMS dependencies.

### AD-2 — Fail-closed encryption key without breaking boot
- **Binds:** `INV-1`, `INV-4`, `MVP INV-5`
- **Prevents:** Plaintext fallback, global-token substitution, and startup failures when no DB-backed account is configured.
- **Rule:** `insta-api` shall start normally when `INSTAGRAM_TOKEN_ENCRYPTION_KEY` is unset; `insta-api` shall return HTTP `503` on account token create/rotate and transition linked publish jobs to `PUBLISH_FAILED` when encryption or decryption fails (including `keyVersion` mismatch in single-key mode).
- **Why:** Keeps local dev, E01, and legacy env-account flows runnable without a key while failing closed for DB-backed accounts.

### AD-3 — Snapshot `instagramAccountId` onto `Job` at creation/upload
- **Binds:** `INV-4`, `OKR-2` (`0` cross-account misroutes)
- **Prevents:** Rebinding a Brand Kit from rerouting already-queued or already-approved jobs to another Instagram account.
- **Rule:** `GenerationService` shall validate explicit `brandKitId`/`instagramAccountId` (rejecting mismatched or nonexistent IDs with `400`), snapshot `job.instagramAccountId` on create/upload, and resolve `job.instagramAccountId` before `job.brandKitId` at publish time.
- **Why:** Keeps scheduled job routing deterministic across Brand Kit edits.

### AD-4 — Legacy global account scoped strictly to unlinked jobs
- **Binds:** `INV-4`, `INV-5`, `INV-6`
- **Prevents:** Cross-account bleed on linked jobs and regression of `req05` dry-run tests on unlinked jobs.
- **Rule:** `InstagramCredentialResolver` shall fall back to global `InstagramProperties` only when both `job.instagramAccountId` and `job.brandKitId` are null; while `dryRun=true`, unlinked legacy jobs may proceed with blank global credentials, whereas linked jobs always validate account credentials and throw `AccountCredentialException` on failure.
- **Why:** Preserves pre-E02 behavior and existing `req05` test guarantees without weakening `INV-4`.

### AD-5 — Derived read-time token health status (`now <= tokenExpiresAt <= now + 7d`)
- **Binds:** `OKR-2` (Good)
- **Prevents:** Stale `ACTIVE` status flags when `SCHEDULING_ENABLED=false`.
- **Rule:** `InstagramAccountResponse` shall derive `EXPIRING_SOON` when `now <= tokenExpiresAt <= now + 7d` and `EXPIRED` when `tokenExpiresAt < now`, storing only `ACTIVE` and `DISCONNECTED` in `instagram_accounts`.
- **Why:** Matches the existing derived `Scheduled` status pattern in `/queue` without requiring a cron job.

### AD-6 — Introduce Flyway with `V1` baseline and `ddl-auto=validate`
- **Binds:** `INV-6`, `INV-7`, `OKR-2`
- **Prevents:** Hibernate schema drift across PostgreSQL/Supabase environments and unrepeatable `E02`–`E04` migrations.
- **Rule:** `insta-api` shall enable Flyway via `spring-boot-starter-flyway` and `flyway-database-postgresql` with `spring.flyway.enabled=true`, `baseline-on-migrate=true`, `baseline-version=1`, H2 `MODE=PostgreSQL` in test properties, and `spring.jpa.hibernate.ddl-auto=validate`.
- **Why:** Verified required starter split for Spring Boot `4.1.0`; establishes clean migration rails for `E03`/`E04`.

### AD-7 — Secret redaction & browser credential boundary
- **Binds:** `INV-2`, `INV-3`
- **Prevents:** Leaking `access_token` query parameters or encrypted envelopes through exception messages, logs, SSE events, `job.errorMessage`, or browser storage.
- **Rule:** `SecretRedactor` shall scrub `access_token=[^&\s"']+` from every Meta HTTP error, warning log, `job.errorMessage`, and SSE payload; `InstagramAccount` entity shall exclude `encryptedAccessToken` from `toString()`; and `carousel-maker-ui` shall persist only `instagramAccountId` UUID references (`INV-3`). Automated tests shall verify zero raw tokens via a Logback appender check (following `req18`).
- **Why:** Live Meta calls currently pass `access_token` in URL query parameters (`InstagramPublisherService.java` and `AnalyticsService.java`), making URL scrubbing mandatory for `INV-2`.

## Stack

Verified Spring Boot `4.1.0` BOM coordinates:

| Name | Version | Purpose |
| --- | --- | --- |
| `org.springframework.boot:spring-boot-starter-flyway` | Spring Boot `4.1.0` BOM | Auto-configures Flyway lifecycle in modularized Spring Boot 4 |
| `org.flywaydb:flyway-database-postgresql` | Spring Boot `4.1.0` BOM | PostgreSQL dialect support for Flyway |
| JDK `javax.crypto` (`AES/GCM/NoPadding`) | Java `21` stdlib | Token encryption/decryption (no extra dependency) |

## Spine impact and deferred

- **No parent `arch-spine` exists.** No spine `AD-n` conflicts.
- **Integration doc required at build time (per root `AGENTS.md`):** Add `docs/multi-account-setup.md` documenting `INSTAGRAM_TOKEN_ENCRYPTION_KEY`, `INSTAGRAM_TOKEN_ENCRYPTION_KEY_VERSION`, Flyway baseline setup, and env-var entries in `.env.example`.
- **Spec update at E02 close:** Update `docs/specs/automation_spec.md` §3A/§3C/§3D for `/api/v1/instagram-accounts`, `Job.mediaFormat`, `brandKitId`, `instagramAccountId`, `SecretRedactor`, and Flyway.
- **Deferred to `bmad-agent-dev`:** Package layout, repository method names, UI modal/form layout inside `BrandKitBar` and `/queue`/`/insights` filter pills (following `carousel-maker-ui/DESIGN.md`).
- **Carried MVP note:** Keep `useInstaApiStatus` health probe clean if backend CORS/actuator health is touched.

## Open questions

1. **Existing Postgres `V1` baseline verification (Owner: User / Dev at E02 S1 build):** Before running `V1`/`V2` against the live PostgreSQL/Supabase database, inspect the live schema (`pg_dump --schema-only` or `\dt+`) to confirm no manual columns or indexes diverge from current JPA entities so `baseline-on-migrate=true` starts cleanly at `V1`.
