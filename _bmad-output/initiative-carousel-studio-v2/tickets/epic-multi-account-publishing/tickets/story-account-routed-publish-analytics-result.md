---
title: "Account-routed publishing, Brand Kit binding, and per-account analytics"
ticket: 2
status: built
interactive: true
review: medium
baseline_revision: "1b62b1de8f21a9babb69bbed14fe4e5f9e861871"
---

# E02 Story 2 Result — Account-routed publishing, Brand Kit binding, and per-account analytics

## Summary

Wired Story 1's encrypted `instagram_accounts` registry and `SecretRedactor` into `BrandKitController`, `GenerationController`/`GenerationService`, `InstagramCredentialResolver`, `InstagramPublisherService`, `PublisherScheduler`, `JobEventService`, and `AnalyticsController`/`AnalyticsService`. Linked jobs now validate and snapshot `brandKitId`, `instagramAccountId`, and `mediaFormat` (`CAROUSEL` only in E02), route publishing and analytics strictly per account with redacted `PUBLISH_FAILED` handling (including under `dryRun=true`), and preserve unlinked legacy jobs (`req05`).

## Changes

- **New:**
  - `insta-api/src/main/java/com/instaworkflow/api/dto/MediaFormat.java`
  - `insta-api/src/main/java/com/instaworkflow/api/dto/CreatePostInsightRequest.java`
  - `insta-api/src/main/java/com/instaworkflow/api/service/AccountCredentialException.java`
  - `insta-api/src/main/java/com/instaworkflow/api/service/InstagramCredentialResolver.java`
  - `insta-api/src/test/java/com/instaworkflow/api/MultiAccountRoutingTests.java`
  - `insta-api/src/test/java/com/instaworkflow/api/MultiAccountPublishingIsolationTests.java`
- **Modified:**
  - `insta-api/src/main/java/com/instaworkflow/api/controller/BrandKitController.java`
  - `insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java`
  - `insta-api/src/main/java/com/instaworkflow/api/controller/GenerationControllerAdvice.java`
  - `insta-api/src/main/java/com/instaworkflow/api/controller/AnalyticsController.java`
  - `insta-api/src/main/java/com/instaworkflow/api/dto/GenerationRequest.java`
  - `insta-api/src/main/java/com/instaworkflow/api/repository/JobRepository.java`
  - `insta-api/src/main/java/com/instaworkflow/api/repository/PostInsightRepository.java`
  - `insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java`
  - `insta-api/src/main/java/com/instaworkflow/api/service/InstagramPublisherService.java`
  - `insta-api/src/main/java/com/instaworkflow/api/service/PublisherScheduler.java`
  - `insta-api/src/main/java/com/instaworkflow/api/service/JobEventService.java`
  - `insta-api/src/main/java/com/instaworkflow/api/service/AnalyticsService.java`

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E02-REQ-06 | `BrandKitController.java:167` (`JsonNode` `instagramAccountId` bind/preserve/clear/400), `BrandKitController.java:332` (`BrandKitResponse`) | `MultiAccountRoutingTests.req06_brandKitPutBindsPreservesClearsAndValidatesInstagramAccountId` | PASS (`.\insta-api\gradlew.bat -p insta-api test`, exit 0) |
| E02-REQ-07 | `MediaFormat.java`, `GenerationService.java:265`, `GenerationService.java:353`, `GenerationService.java:468`, `GenerationController.java`, `JobRepository.java` | `MultiAccountRoutingTests.req07_*` (snapshot, rebind survival, unlinked kit, reserved/unknown formats, mismatch 400, upload pre-storage validation, `?instagramAccountId=` filter + date range, null/blank `mediaFormat` default) | PASS |
| E02-REQ-08 | `InstagramCredentialResolver.java`, `AccountCredentialException.java`, `InstagramPublisherService.java:80-100` | `MultiAccountPublishingIsolationTests.req08_*`, `InstagramPublisherServiceTests.req05_dryRunSkipsMetaCallsAndSchedulerLeavesJobApproved`, `MultiAccountPublishingIsolationTests.req04_livePublishWithPersistedMediaIdShortCircuitsBeforeCredentialResolution` | PASS |
| E02-REQ-09 | `InstagramPublisherService.java:327`, `PublisherScheduler.java:75`, `JobEventService.java:49` | `MultiAccountPublishingIsolationTests.req09_*` (live routing, `@handle` warning without `INSTAGRAM_ACCESS_TOKEN`, Logback redaction, captured SSE payload redaction), `InstagramPublisherServiceTests.req18_oauthTokenExpiryErrorLogsActionableWarningAndRethrows` | PASS |
| E02-REQ-10 | `CreatePostInsightRequest.java`, `AnalyticsService.java:73`, `AnalyticsService.java:108`, `AnalyticsService.java:169-201`, `AnalyticsController.java`, `PostInsightRepository.java` | `MultiAccountPublishingIsolationTests.req10_*` (per-account insights loop isolation, DTO copy/mismatch/negative check, scoped summary + deterministic `recommendedPillar`, unscoped `/recommended-pillar`, malformed UUID 400) | PASS |
| INV-2 | `SecretRedactor` applied across `AccountCredentialException`, `InstagramPublisherService`, `PublisherScheduler`, `JobEventService`, `AnalyticsService`, `GenerationController`, `GenerationControllerAdvice`, `BrandKitController`, `AnalyticsController` | Logback `ListAppender` + SSE event capture assertions in `MultiAccountPublishingIsolationTests` | PASS |
| INV-4 | `InstagramCredentialResolver` (no global fallback for linked jobs), `GenerationService.resolveRouting`, `PublisherScheduler.publishJob` | `MultiAccountPublishingIsolationTests.req08And09_*`, `req08_missingEncryptionKey*`, `req09_livePublish*` | PASS |
| INV-5 | `InstagramPublisherService.java:98` (`dryRun=true` validates payload & account without `media_publish`) | `MultiAccountPublishingIsolationTests.req08And09_*`, `InstagramPublisherServiceTests.req05_*` | PASS |
| INV-6 | `MediaFormat.defaultIfNull`, legacy 1-arg `recommendNextPillar(candidates)`, unlinked global `InstagramProperties` fallback | `MultiAccountRoutingTests.req07_nullOrBlank*`, `InstagramPublisherServiceTests.req05_*`, `AnalyticsSummaryTests` | PASS |
| INV-7 | `GenerationService.java:127,145,276,468` (`effectiveTenantId = tenantId != null ? tenantId : DEFAULT_TENANT_ID`) | `MultiAccountRoutingTests.req07_createSnapshotsAccount*`, `req07_uploadValidatesRouting*` | PASS |
| MVP INV-1 | Preserved 1-arg `recommendNextPillar(candidates)`, `GET /api/v1/analytics/recommended-pillar`, and legacy constructors on `GenerationService`/`InstagramPublisherService` | Full suite `tests=143 failures=0 errors=0 skipped=0` | PASS |
| Live Meta Graph API v25.0 & live Postgres/Supabase schema | External systems | None | `NOT VERIFIED` |

## Review

- **Level:** `medium` (independent fresh read-only `research` subagent running `review-two-pass.md`, no author summary passed).
- **Verdict:** 0 high, 0 medium, 3 low (all 3 confirmed and fixed in one pass; zero rejected findings).
  1. `InstagramPublisherService.java:87-105` — Moved live (`!dryRun`) `instagramMediaId` idempotent short-circuit back before `credentialResolver.resolveForJob(...)` so already-published jobs do not turn into `PUBLISH_FAILED` if credentials expire during retry; added `req04_livePublishWithPersistedMediaIdShortCircuitsBeforeCredentialResolution`.
  2. `MultiAccountPublishingIsolationTests.java:346-363` — Replaced log-only check in `req09_jobEventServiceRedactsTokensInSsePayload` with a capturing `SseEmitter` spy verifying the actual SSE event payload contains `access_token=[REDACTED]` and omits `TOKEN_A`.
  3. `MultiAccountRoutingTests.java:514-526` — Updated `req07_nullOrBlankMediaFormatInCarouselResponseDefaultsToCarousel` to test `null` and `"   "` directly via `CarouselResponse.from(...)` and null-set entity persistence.
- **Coverage gaps:** None within Story 2 scope. Live Meta Graph API v25.0 and live Postgres/Supabase schema parity remain `NOT VERIFIED` (tracked as Open Question #1 in `arch-epic-multi-account-publishing.md`).
- **Post-fix verification:** `.\insta-api\gradlew.bat -p insta-api test` -> exit `0`, `tests=143 failures=0 errors=0 skipped=0`.

## Notes for Story 3

- `BrandKitResponse` now includes `instagramAccountId: UUID | null`; omitting `instagramAccountId` on `PUT /api/v1/brand-kits/{id}` preserves the backend binding, while sending `null` clears it.
- `POST /api/v1/carousels`, `POST /api/v1/carousels/upload`, and `CarouselResponse` expose `brandKitId`, `instagramAccountId`, and `mediaFormat` (`"CAROUSEL"` only in E02).
- `GET /api/v1/carousels` and `GET /api/v1/analytics/summary` accept `?instagramAccountId=<uuid>`.
- `POST /api/v1/analytics/insights` now takes `CreatePostInsightRequest` DTO (`jobId`, `instagramAccountId`, `instagramMediaId`, `pillar`, `tone`, non-negative metrics).
