---
id: 2
type: story
title: "Account-routed publishing, Brand Kit binding, and per-account analytics"
parent: epic-multi-account-publishing
covers: ["E02-REQ-06", "E02-REQ-07", "E02-REQ-08", "E02-REQ-09", "E02-REQ-10"]
okrs: ["OKR-2"]
invariants: ["INV-2", "INV-4", "INV-5", "INV-6", "INV-7"]
context:
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/arch-epic-multi-account-publishing/arch-epic-multi-account-publishing.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/arch-epic-multi-account-publishing/contract.yaml
  - insta-api/src/main/java/com/instaworkflow/api/config/InstagramProperties.java
  - insta-api/src/main/java/com/instaworkflow/api/controller/BrandKitController.java
  - insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java
  - insta-api/src/main/java/com/instaworkflow/api/controller/AnalyticsController.java
  - insta-api/src/main/java/com/instaworkflow/api/dto/GenerationRequest.java
  - insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/InstagramPublisherService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/PublisherScheduler.java
  - insta-api/src/main/java/com/instaworkflow/api/service/AnalyticsService.java
  - insta-api/src/main/java/com/instaworkflow/api/repository/JobRepository.java
  - insta-api/src/main/java/com/instaworkflow/api/repository/PostInsightRepository.java
  - insta-api/src/test/java/com/instaworkflow/api/InstagramPublisherServiceTests.java
after: [1]
refined: true
hitl: false
risk: medium
---

# Account-routed publishing, Brand Kit binding, and per-account analytics

## Description

Wire Story `1`'s encrypted `instagram_accounts` registry and `SecretRedactor` into Brand Kits, carousel generation/upload, publishing, scheduling, and analytics so every linked job routes strictly to its snapshotted Instagram account while legacy unlinked jobs keep working unchanged.

- **Brand Kit & Job routing:** `BrandKitController` binds `instagramAccountId` via `JsonNode`; `GenerationController`/`GenerationService` validate and snapshot `brandKitId`, `instagramAccountId`, and `mediaFormat` (`CAROUSEL` only in `E02`) and filter `GET /api/v1/carousels?instagramAccountId=<uuid>`.
- **Publishing & scheduler isolation:** `InstagramCredentialResolver` resolves `job.instagramAccountId` before `job.brandKitId`, keeps global `InstagramProperties` strictly for unlinked legacy jobs (`req05` preserved), throws `AccountCredentialException` (`RuntimeException`) on linked failures even in `dryRun`, and `PublisherScheduler` records redacted `PUBLISH_FAILED` with SSE updates.
- **Analytics isolation:** `AnalyticsService` polls published jobs independently per account, copies `job.instagramAccountId` onto new `PostInsight` rows, switches `POST /api/v1/analytics/insights` to `CreatePostInsightRequest` DTO, and scopes `GET /api/v1/analytics/summary?instagramAccountId=<uuid>` and `recommendNextPillar()`.

## Requirements

- **E02-REQ-06 — Brand Kit account binding API (`INV-4`, `INV-6`):**
  - `BrandKitController` shall include `instagramAccountId` (`UUID | null`) in `GET /api/v1/brand-kits`, `GET /api/v1/brand-kits/{id}`, and `PUT /api/v1/brand-kits/{id}` responses (sharing `BrandKitResponse`).
  - `PUT /api/v1/brand-kits/{id}` shall parse JSON via `JsonNode` so an omitted `instagramAccountId` preserves the existing binding and an explicit `null` clears it.
  - IF `PUT /api/v1/brand-kits/{id}` supplies a non-null `instagramAccountId` that does not exist for `DEFAULT_TENANT_ID`, THEN `BrandKitController` shall return `400 Bad Request` with `{"error": "..."}`.
- **E02-REQ-07 — Job account snapshotting, `mediaFormat` guard & queue filter (`INV-6`, `INV-7`, `OKR-2`):**
  - `GenerationController` and `GenerationService` shall accept optional `brandKitId`, `instagramAccountId`, and `mediaFormat` (blank/whitespace defaults to `"CAROUSEL"`) on `POST /api/v1/carousels` and `POST /api/v1/carousels/upload` and expose all three on `CarouselResponse` (defaulting null `mediaFormat` to `"CAROUSEL"`).
  - `GenerationService` shall validate `brandKitId`, `instagramAccountId`, and `mediaFormat` before uploading slides in `createUploadedJob` to prevent orphaned uploads on `400`.
  - IF `mediaFormat` is a reserved value (`SINGLE_IMAGE`, `STORY`, `REEL`) or unknown, THEN `insta-api` shall return `400 Bad Request` with `{"error": "..."}` without creating a `Job`.
  - IF an explicit `brandKitId` or `instagramAccountId` does not exist for `DEFAULT_TENANT_ID`, OR a linked `brandKitId` (Account A) and a different explicit `instagramAccountId` (Account B) are both supplied, THEN `insta-api` shall return `400 Bad Request` with `{"error": "..."}`.
  - WHEN creating or uploading a valid job, `GenerationService` shall persist `job.tenantId = 1L` (`INV-7`) and snapshot `job.instagramAccountId` (from explicit param when `brandKitId` is omitted or unlinked, or from `brand_kit.instagram_account_id` when linked); WHEN `brandKitId` is valid and unlinked with omitted `instagramAccountId`, it shall persist `job.instagramAccountId = null`.
  - `GET /api/v1/carousels` shall support optional `?instagramAccountId=<uuid>` (combinable with `from`/`to`), returning `400 Bad Request` `{"error": "..."}` on malformed UUIDs.
- **E02-REQ-08 — Account-routed credential resolution & legacy preservation (`INV-4`, `INV-5`, `INV-6`, `OKR-2`):**
  - `InstagramCredentialResolver.resolveForJob(job, dryRun)` shall resolve `job.instagramAccountId` first, then `job.brandKitId`, and fall back to global `InstagramProperties` solely when both are null.
  - IF a linked job's account or kit is missing, unlinked, `DISCONNECTED`, `EXPIRED`, lacks an encrypted token, or fails decryption, THEN `InstagramCredentialResolver` shall throw `AccountCredentialException` (subclass of `RuntimeException`, not `IllegalStateException`) even when `dryRun=true`.
  - WHILE `dryRun=true`, `InstagramCredentialResolver` shall allow unlinked legacy jobs (`brandKitId == null && instagramAccountId == null`) to proceed with blank global credentials (`req05`).
- **E02-REQ-09 — Isolated publishing, scheduler failure handling & redacted warnings (`INV-2`, `INV-4`, `INV-5`):**
  - `InstagramPublisherService` shall execute container creation, polling, and `media_publish` solely with the resolved credentials, scrub `access_token=` via `SecretRedactor` in every error and warning log, and name the account handle (never `INSTAGRAM_ACCESS_TOKEN`) in token-expiry warnings for DB-backed accounts.
  - `PublisherScheduler.publishJob` shall catch `AccountCredentialException` before the `IllegalStateException` conflict branch, persist the redacted `job.errorMessage`, transition the job to `PUBLISH_FAILED` (including during `dryRun=true` for broken linked accounts), and emit an SSE status event; `JobEventService` shall also apply `SecretRedactor` when emitting SSE event messages.
- **E02-REQ-10 — Per-account analytics isolation & DTO contract (`INV-2`, `INV-4`, `OKR-2`):**
  - `AnalyticsService.collectInsightsForPublishedJobs()` shall resolve each published job's credentials inside a per-job `try/catch`, log a redacted warning on failure without halting remaining accounts, and copy `job.instagramAccountId` onto newly saved `PostInsight` rows.
  - `POST /api/v1/analytics/insights` shall accept `CreatePostInsightRequest` DTO (replacing direct JPA entity binding), return `400` `{"error": "..."}` when supplied `jobId` and `instagramAccountId` disagree, and copy `job.instagramAccountId` when omitted.
  - `GET /api/v1/analytics/summary` shall accept optional `?instagramAccountId=<uuid>` and scope `totalSamples`, `avgEngagementByPillar`, `avgEngagementByTone`, and `recommendedPillar` (`recommendNextPillar(candidates, instagramAccountId)`) when supplied, while preserving the existing 1-arg `recommendNextPillar(candidates)` overload for `GET /api/v1/analytics/recommended-pillar` (`MVP INV-1`).
  - `BrandKitController` and `AnalyticsController` shall return JSON `400 {"error": "..."}` on malformed UUID query parameters or invalid JSON payloads (via local `@ExceptionHandler` or widened `GenerationControllerAdvice`).

## Invariants & Boundaries

- Binding invariants: `INV-2` (Secret redaction), `INV-4` (Account-routed publishing), `INV-5` (Dry-run safety across formats), `INV-6` (Legacy carousel preservation), `INV-7` (Future tenant readiness), `MVP INV-1` (backwards-compatible endpoints).
- Must not change: `InstagramPublisherServiceTests.req05_dryRunSkipsMetaCallsAndSchedulerLeavesJobApproved` must stay green. Unlinked legacy jobs omit no existing behavior. Do not implement `SINGLE_IMAGE`, `STORY`, or `REEL` publishing (`E03`/`E04`).

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E02-REQ-06 | `PUT /api/v1/brand-kits/{id}` with valid UUID, omitted key, explicit `null`, nonexistent UUID | Binding saved; omitted keeps binding; explicit `null` clears; nonexistent returns `400` | MockMvc test |
| E02-REQ-07 | Create/upload with linked kit A, rebind kit A to B, create with `brandKitId=A` + `instagramAccountId=B`, reserved `mediaFormat=REEL`, valid unlinked kit, filter `GET /carousels?instagramAccountId=A` | Earlier job retains account A snapshot and `tenantId == 1L`; mismatch and `REEL` return `400` without uploading slides; unlinked kit persists `null` account; filter returns only account A jobs | MockMvc + service tests |
| E02-REQ-08 & 09 | Two accounts (A active, B expired/disconnected/key missing) in both `dryRun=true` and `dryRun=false`; unlinked job with blank global creds (`dryRun=true`) | Account A succeeds with zero Meta `media_publish` calls under `dryRun=true` (`INV-5`); Account B becomes `PUBLISH_FAILED` with redacted `errorMessage` + redacted SSE (even in `dryRun=true`); zero fallback to global env; `req05` passes | Integration + Logback appender tests |
| E02-REQ-10 | Two accounts in `collectInsightsForPublishedJobs()` (one invalid token); `POST /insights` mismatch; `GET /summary?instagramAccountId=A` | Valid account records `PostInsight` with `instagramAccountId`; bad account logs redacted warning and does not abort loop; mismatch `400`; summary + `recommendedPillar` scoped to A | Service + MockMvc tests |

Verify: Run `.\insta-api\gradlew.bat -p insta-api test` and confirm two-account isolation tests, `req05`, `400` mismatch/reserved-format checks, and Logback redaction checks all pass with zero failures.

## References

- parent — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/epic-multi-account-publishing.md`, section Requirements
- architecture — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/arch-epic-multi-account-publishing/arch-epic-multi-account-publishing.md` (`AD-2`, `AD-3`, `AD-4`, `AD-7`)
- contract — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/arch-epic-multi-account-publishing/contract.yaml`
