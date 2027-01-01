---
id: 1
type: story
title: "Threads account registry and dry-run/live media publishing"
parent: epic-threads-publishing
covers: ["REQ-01", "REQ-02", "REQ-03", "REQ-04", "REQ-05", "REQ-06", "REQ-07"]
okrs: ["OKR-1"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-4", "INV-6"]
context:
  - insta-api/src/main/resources/application.properties
  - insta-api/src/main/resources/db/migration/V2__multi_account_publishing.sql
  - insta-api/src/main/java/com/instaworkflow/api/entity/Job.java
  - insta-api/src/main/java/com/instaworkflow/api/entity/BrandKitEntity.java
  - insta-api/src/main/java/com/instaworkflow/api/entity/InstagramAccount.java
  - insta-api/src/main/java/com/instaworkflow/api/dto/MediaFormat.java
  - insta-api/src/main/java/com/instaworkflow/api/config/InstagramProperties.java
  - insta-api/src/main/java/com/instaworkflow/api/repository/JobRepository.java
  - insta-api/src/main/java/com/instaworkflow/api/service/InstagramTokenCryptoService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/InstagramCredentialResolver.java
  - insta-api/src/main/java/com/instaworkflow/api/service/InstagramPublisherService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/PublisherScheduler.java
  - insta-api/src/main/java/com/instaworkflow/api/service/JobRecoveryService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/AccountExpiryMonitor.java
  - insta-api/src/main/java/com/instaworkflow/api/service/NotificationService.java
  - _bmad-output/epic-threads-publishing/arch-epic-threads/arch-epic-threads.md
  - _bmad-output/epic-threads-publishing/arch-epic-threads/contract.yaml
  - .env.example
after: []
refined: true
hitl: false
risk: high
---

# Threads account registry and dry-run/live media publishing

## Description

Adds Meta Threads (`graph.threads.net/v1.0`) account management and independent media publishing to `insta-api`. Operators store Threads OAuth credentials encrypted under a dedicated `THREADS_TOKEN_ENCRYPTION_KEY`, trigger or retry publishing of `CAROUSEL`, `SINGLE_IMAGE`, and `REEL` jobs (defaulting to `THREADS_DRY_RUN=true`), and get recovery and token-expiry alerts without altering existing Instagram workflows.

**What changes:**
- **Database (`V9__threads_publishing.sql`):** Adds `threads_accounts`, `brand_kits.threads_account_id`, and additive `jobs.threads_*` columns (`threads_account_id`, `publish_to_threads`, `threads_status`, `threads_container_id`, `threads_media_id`, `threads_text`, `threads_error_message`).
- **Credentials & API:** Adds `ThreadsProperties`, `ThreadsTokenCryptoService` (reusing the AES-256-GCM cipher envelope from `InstagramTokenCryptoService` with `THREADS_TOKEN_ENCRYPTION_KEY`), `ThreadsCredentialResolver`, and `ThreadsAccountController` (`/api/v1/threads-accounts`).
- **Publishing & Ops:** Adds `ThreadsPublisherService`, `/publish-threads` and `/retry-threads` endpoints, `PublisherScheduler` Threads pass, `JobRecoveryService` stuck-row recovery, `AccountExpiryMonitor` Threads sweep, `docs/threads-publishing-setup.md`, and `.env.example` entries.

## Requirements

- **REQ-01 — Threads account registry:** WHEN an operator calls `POST /api/v1/threads-accounts` with valid `threadsUserId`, `handle`, and `accessToken`, `insta-api` shall encrypt the token with `THREADS_TOKEN_ENCRYPTION_KEY` (AES-256-GCM, `{tenantId}:{accountId}` AAD) and return `201 Created` with no raw token field.
- **REQ-02 — Account registry validation & guards:** IF `THREADS_TOKEN_ENCRYPTION_KEY` is missing/invalid, `(tenant_id, threads_user_id)` already exists, or `DELETE` targets a referenced account, THEN `insta-api` shall return `503`, `409`, or `409` respectively without leaving partial rows.
- **REQ-03 — Credential resolution precedence:** `ThreadsCredentialResolver` shall resolve credentials strictly in order `job.threadsAccountId` → `brandKit.threadsAccountId` → global `ThreadsProperties` (solely when both IDs are null), throwing `AccountCredentialException` when a linked account is missing, disconnected, expired, or fails decryption.
- **REQ-04 — Format dispatch & `STORY` rejection:** WHEN publishing a job to Threads, `ThreadsPublisherService` shall map `CAROUSEL` (`>= 2` URLs) → `CAROUSEL`, `CAROUSEL` (`1` URL) / `SINGLE_IMAGE` → `IMAGE`, `REEL` → `VIDEO`, and `THREADS_TEXT` → `TEXT`, and reject `STORY` with `400 Bad Request`.
- **REQ-05 — Text bounds & IG caption derivation:** IF explicit `threadsText` exceeds `500` characters or has `> 5` unique URLs, THEN `insta-api` shall return `400 Bad Request`; WHEN cross-posting with blank `threadsText`, `insta-api` shall strip trailing hashtag blocks if needed and truncate `job.caption` cleanly at a word boundary to `<= 500` characters.
- **REQ-06 — Idempotent container persistence & retry:** `ThreadsPublisherService` shall save `threadsContainerId` immediately after container creation, short-circuit if `threadsMediaId` already exists, retry HTTP `429` via Resilience4j (`threads` instance), and expose `POST /api/v1/carousels/{jobId}/publish-threads` and `POST /api/v1/carousels/{jobId}/retry-threads?resetContainer=false`.
- **REQ-07 — Scheduler, recovery, expiry alerts & setup doc (OKR-1):** `PublisherScheduler` shall atomically claim `threads_status = 'PENDING'` rows (`PENDING -> PUBLISHING -> PUBLISHED | PUBLISH_FAILED`) independently of `jobs.status`; `JobRecoveryService` shall recover stuck `threads_status = 'PUBLISHING'` rows on startup (marking `PUBLISHED` if `threadsMediaId` is set, else `PUBLISH_FAILED` preserving `threadsContainerId`); `AccountExpiryMonitor` shall alert on expiring Threads accounts; and this story shall add `docs/threads-publishing-setup.md` plus `.env.example` entries.

## Invariants & Boundaries

- Binding invariants: `INV-1` (additive schema), `INV-2` (independent publish lifecycle), `INV-3` (dedicated `THREADS_TOKEN_ENCRYPTION_KEY`), `INV-4` (dry-run default `true`), `INV-6` (`SecretRedactor` on all errors/logs/SSE/webhooks).
- Must not change: Existing `instagram_accounts` table, `InstagramPublisherService`, `InstagramTokenCryptoService` env-var names, or `jobs.status` when only Threads runs/fails.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| REQ-01 / REQ-02 | `POST /api/v1/threads-accounts` valid / missing key / duplicate | `201` (no raw token) / `503` / `409` | MockMvc + H2 test |
| REQ-03 | Linked account disconnected or expired (even with `dryRun=true`) | `AccountCredentialException`, `threads_status = PUBLISH_FAILED`, `jobs.status` untouched | Unit test |
| REQ-04 | Publish `CAROUSEL`, `SINGLE_IMAGE`, `REEL`, `STORY` | Correct `media_type` calls on `graph.threads.net`; `STORY` returns `400` | Mocked `RestClient` test |
| REQ-05 | Explicit `501`-char text or `6` unique URLs; blank text with long IG caption | `400` on explicit invalid; word-boundary truncation `<= 500` on derived | Unit test |
| REQ-06 | Retry after persisted `threadsContainerId`; existing `threadsMediaId` | Skips container creation on retry; short-circuits publish if mediaId set | Mocked `RestClient` test |
| REQ-07 | Startup with stuck `threads_status = PUBLISHING` (with/without `threadsMediaId`) | Recovers to `PUBLISHED` or `PUBLISH_FAILED` with redacted guidance | `JobRecoveryService` test |

Verify: Run `.\gradlew.bat test --offline` in `insta-api/` and confirm all new Threads tests and existing Instagram tests pass with zero Flyway validation errors.

## References

- parent — _bmad-output/epic-threads-publishing/epic-threads-publishing.md, section Requirements
- architecture — _bmad-output/epic-threads-publishing/arch-epic-threads/arch-epic-threads.md (AD-1..AD-4, AD-6, AD-8)
- contract — _bmad-output/epic-threads-publishing/arch-epic-threads/contract.yaml

## Notes

- Decision (2027-01-01): Uses dedicated `THREADS_TOKEN_ENCRYPTION_KEY` / `THREADS_TOKEN_ENCRYPTION_KEY_VERSION` (separate from `INSTAGRAM_TOKEN_ENCRYPTION_KEY`).
- Decision (2027-01-01): Cross-posting defaults to manual opt-in per job (`publish_to_threads = FALSE`).
