---
title: "Add publish-now and retry endpoints and prove one unattended live Instagram post"
ticket: "2"
status: done
interactive: true
review: "medium"
baseline_revision: "d899b2a08b50be2295cd76fa9100869e76805c61"
---

# Add publish-now and retry endpoints and prove one unattended live Instagram post — Result

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| REQ-07 | `GenerationController.java:78-86`, `GenerationService.java:123-137`, `PublisherScheduler.java:47-84` | `GenerationPublishEndpointsTests.req07_publishNowTransitionsApprovedJobThroughPublishingToPublished`, `req07_publishNowRecordsPublishFailedWhenPublisherThrows`, `req07_publishNowInDryRunLeavesJobApprovedAndEmitsDryRunEvent` | Passed: `APPROVED` triggers `PUBLISHING -> PUBLISHED` (or `PUBLISH_FAILED` with `errorMessage`), and dry-run keeps `APPROVED` with dry-run SSE event. |
| REQ-19 | `JobRepository.java:32-38`, `PublisherScheduler.java:59-67`, `GenerationController.java:83-85` | `GenerationPublishEndpointsTests.req19_publishNowReturns409WhenJobIsNotApproved`, `req19_atomicClaimPreventsDoublePublishWhenJobAlreadyClaimed`, `req19_publishNowReturns409WhenClaimFailsAgainstConcurrentUpdate` | Passed: non-`APPROVED` returns HTTP `409 Conflict`; atomic `UPDATE` claim returns `1` once and `0` on second claim, returning `409` on concurrent claim loss. |
| REQ-08 | `GenerationController.java:88-98`, `GenerationService.java:139-165` | `GenerationPublishEndpointsTests.req08_retryTransitionsFailedJobToApprovedAndHonorsResetContainer` | Passed: `PUBLISH_FAILED -> APPROVED` clears `errorMessage`, keeps `instagramContainerId` by default, and clears it with `?resetContainer=true` (single `save`). |
| REQ-20 | `GenerationService.java:148-151`, `GenerationController.java:95-97` | `GenerationPublishEndpointsTests.req20_retryReturns409WhenJobIsNotPublishFailed` | Passed: non-`PUBLISH_FAILED` returns HTTP `409 Conflict` with JSON `{"error": ...}`. |
| REQ-10 | `GenerationController.java:109-146`, `DiscoveryController.java:16-36` | `GenerationPublishEndpointsTests.req10_getEndpointsExposeObservabilityFieldsAndGlobalDryRunFlag` | Passed: `GET /api/v1/carousels` and `GET /api/v1/carousels/{jobId}` return `instagramContainerId`, `instagramMediaId`, `dryRun` (global `instagram.dry-run`), `errorMessage`, and `scheduledAt`. |
| REQ-09 | `PublisherScheduler.java` (`@Scheduled(fixedDelay = 60000)`), `docs/specs/TODO.md:29` | Live Docker Compose unattended run (`2026-12-25`, `hitl`) | Verified live: `GET /api/v1/carousels/1db4f826-fab2-4e48-a444-06c5e02467bc` returned `status=PUBLISHED`, `dryRun=false`, `instagramContainerId=18041499731887674`, `instagramMediaId=18121090598023973`, `errorMessage=null`. `docs/specs/TODO.md` Phase 3 checked off. |
| INV-1 | `PublisherScheduler.java:51-58` | `req07_publishNowInDryRunLeavesJobApprovedAndEmitsDryRunEvent` | Dry-run never calls `media_publish`. |
| INV-2 | `InstagramPublisherService.java:69,129-158` | Story 1 `req02_*` tests + Story 2 live run | Non-HTTPS URLs rejected before Meta calls; live run used HTTPS Cloudinary URLs. |
| INV-3 | `.env.example`, `docker-compose.yml` | Diff inspection + `git ls-files .env` | No real credentials committed or hardcoded. |
| INV-4 | `docker-compose.yml:28-34` | Diff inspection | `auth-service` JWT/RBAC and disabled `renderer` untouched. |
| OKR-1 | See REQ-09 row above + `docs/specs/TODO.md:29` | Live Docker Compose unattended run (`2026-12-25`) | Verified: `>= 1` unattended live post (`instagramMediaId=18121090598023973`, `status=PUBLISHED`); `TODO.md` Phase 3 checked off. |
| OKR-2 | See REQ-07, REQ-08, REQ-10, REQ-19, REQ-20 rows above | `.\gradlew.bat test` (`53/53` pass, incl. `PublishingAndUploadBoundaryE2eTests`) | Verified: idempotent resume, `publish-now`/`retry` with `409` guards & atomic claim, observability fields, HTTP `429` `@Retry` 3-attempt exponential backoff (exhaust + recover), and HTTP `400` no-retry over real embedded server. |

## Verification Commands

- `.\gradlew.bat test` (in `insta-api/`, post-fix): `BUILD SUCCESSFUL in 44s` — **36 tests, 0 failures, 0 errors, 0 skipped** (`GenerationPublishEndpointsTests`: 9, `InstaApiApplicationTests`: 1, `InstagramPublisherServiceTests`: 19, `PipelineFeatureTests`: 7).
- Live Docker Compose unattended check (`GET /api/v1/carousels/1db4f826-fab2-4e48-a444-06c5e02467bc`): `status=PUBLISHED`, `dryRun=false`, `instagramContainerId=18041499731887674`, `instagramMediaId=18121090598023973`, `errorMessage=null` (confirms Meta Graph API `v25.0` live acceptance and PostgreSQL runtime persistence).
- **E2E verified (`2026-12-25`):** `PublishingAndUploadBoundaryE2eTests` verified Resilience4j `@Retry(name = "instagram")` over real embedded Tomcat + local HTTP stub under Spring Boot `4.1.0` (`429` exhausts 3 attempts with exponential backoff, `429` recovers on attempt 3, `400` fails immediately with 1 attempt). Also fixed two real bugs in `insta-api/src/main/resources/application.properties`: `instagram.api.url` -> `instagram.api-url` (so `INSTAGRAM_API_URL` binds to `InstagramProperties.apiUrl`) and `HttpClientErrorException.TooManyRequests` -> `HttpClientErrorException$TooManyRequests` (binary nested class name). Full `.\gradlew.bat test` (including `:processTestAot`): **53/53 passing**.

## Review

- **Level:** `medium` (fresh read-only `research` subagent; session model fallback, no custom `review_model` set).
- **Verdict:** 0 Critical/High; **1 Medium** and **1 Low** confirmed and fixed in one pass (0 rejected):
  1. **[Medium]** Unsynchronized `APPROVED -> PUBLISHING` transition allowed a double-publish race between `publish-now` and `PublisherScheduler` (or concurrent `publish-now` calls) — added atomic conditional `JobRepository.transitionStatus(...)` claim returning `409 Conflict` on `publish-now` or skipping in scheduler when already claimed (+ real H2 atomic claim & race tests).
  2. **[Low]** `docs/specs/automation_spec.md` §3.A omitted `publish-now`, `retry`, and new `CarouselResponse` fields — updated §3.A to match.
  3. Also removed redundant second `jobRepository.save()` in `GenerationService.retryJob` and added `req07_publishNowInDryRunLeavesJobApprovedAndEmitsDryRunEvent`.
- **Separate pre-existing defect (resolved on branch):** `JobRecoveryService.java:32-37` now captures `previous = job.getStatus()` before setting `target`, so recovered jobs record `"Interrupted by server restart while in RENDERING"` / `"PUBLISHING"` instead of the target status (verified by tightened `PipelineFeatureTests.jobRecoveryMarksInFlightJobsAsFailed`, `36/36` passing).
- **Info notes:** Synchronous `publish-now` can hold the HTTP request open during retries/polling; `DiscoveryController`'s updated 2-arg `CarouselResponse.from` mapping is verified by compilation rather than a dedicated controller test.
