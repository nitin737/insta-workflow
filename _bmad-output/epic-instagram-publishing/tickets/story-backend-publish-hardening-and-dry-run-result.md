---
title: "Harden Instagram publisher with env wiring, container polling, idempotent retry, and dry-run mode"
ticket: "1"
status: done
interactive: true
review: "medium"
baseline_revision: "39d6a169612d5a5969b5e4261149003129bc430c"
---

# Harden Instagram publisher with env wiring, container polling, idempotent retry, and dry-run mode — Result

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| REQ-01 | `insta-api/src/main/resources/application.properties:17,23,39-40`, `docker-compose.yml:60-68`, `.env.example:31-42`, `insta-api/src/main/java/com/instaworkflow/api/config/InstagramProperties.java:10-15` | `InstagramPublisherServiceTests.req01_safeDefaultsAreWiredInMainApplicationPropertiesAndBean`; `docker compose --env-file .env.example config --quiet` | Passed: `SCHEDULING_ENABLED=false`, `USE_CLOUDINARY=false`, `INSTAGRAM_API_URL=https://graph.facebook.com/v25.0`, and `INSTAGRAM_DRY_RUN=true` wired cleanly; Compose config exited `0`. |
| REQ-02 | `insta-api/src/main/java/com/instaworkflow/api/service/InstagramPublisherService.java:69,129-158` | `InstagramPublisherServiceTests.req02_rejectsNonHttpsOrInvalidImageUrlsBeforeAnyMetaCall` (8 parameterized cases) & `req02_rejectsNullOrEmptyImageUrlList` | Passed: empty, blank, local path, Windows path, `http://`, `https://`, `https://   `, `ftp://`, null/empty lists, and null elements all throw `IllegalArgumentException` with zero Meta HTTP calls and zero DB saves. |
| REQ-03 | `insta-api/src/main/java/com/instaworkflow/api/service/InstagramPublisherService.java:92-96,108,176-219` | `InstagramPublisherServiceTests.req03AndReq04_pollsChildrenAndParentPersistsContainerIdAndPublishes` | Passed: polls every child (`IN_PROGRESS` -> `FINISHED`) and parent (`FINISHED`) via `MockRestServiceServer` before calling `media_publish`. |
| REQ-17 | `insta-api/src/main/java/com/instaworkflow/api/service/InstagramPublisherService.java:196-218` | `InstagramPublisherServiceTests.req17_childContainerErrorAbortsWithoutCreatingParentOrPublishing`, `req17_parentPollingHttpErrorAbortsWithoutPublishing`, `req17_missingStatusCodeTimesOutWithoutPublishing` | Passed: `ERROR`, HTTP `500`, and missing `status_code` timeout all abort without calling `media_publish`. |
| REQ-04 | `insta-api/src/main/java/com/instaworkflow/api/service/InstagramPublisherService.java:87-115` | `InstagramPublisherServiceTests.req03AndReq04_pollsChildrenAndParentPersistsContainerIdAndPublishes`, `req04_resumesFromPersistedContainerIdWithoutRecreatingContainers`, `req04_skipsDuplicatePublishWhenInstagramMediaIdAlreadyPersisted` | Passed: save snapshots confirm `carousel-99|null` is persisted before parent polling/publish; retries with saved `instagramContainerId` skip container creation; retries with saved `instagramMediaId` skip duplicate `media_publish`. |
| REQ-05 | `insta-api/src/main/java/com/instaworkflow/api/service/InstagramPublisherService.java:72-77`, `insta-api/src/main/java/com/instaworkflow/api/service/PublisherScheduler.java:44-51` | `InstagramPublisherServiceTests.req05_dryRunSkipsMetaCallsAndSchedulerLeavesJobApproved` | Passed: validates HTTPS URLs and caption, skips Meta HTTP calls (even with blank creds), never calls `media_publish`, keeps job `APPROVED`, and emits SSE dry-run event. |
| REQ-18 | `insta-api/src/main/java/com/instaworkflow/api/service/InstagramPublisherService.java:280-297` | `InstagramPublisherServiceTests.req18_oauthTokenExpiryErrorLogsActionableWarningAndRethrows` | Passed: HTTP `400` Meta `OAuthException` code `190` logs `WARN` mentioning `INSTAGRAM_ACCESS_TOKEN` and rethrows. |
| REQ-06 | `docs/instagram-publishing-setup.md`, `docs/specs/automation_spec.md` (§1, §2, §3C, §3D) | Doc inspection + medium review | Passed: env vars, Graph API `v25.0` guidance, Cloudinary requirement, dry-run validation, and live unattended steps documented with zero real secrets. |
| INV-1 | `InstagramPublisherService.java:72-77`, `PublisherScheduler.java:44-51` | `req05_dryRunSkipsMetaCallsAndSchedulerLeavesJobApproved` | `media_publish` is never called when `instagram.dry-run=true`. |
| INV-2 | `InstagramPublisherService.java:69,129-158` | `req02_*` tests (11 invalid URL cases) | Non-HTTPS URLs fail before any Meta call. |
| INV-3 | `.env.example`, `docker-compose.yml`, `docs/instagram-publishing-setup.md` | Diff inspection | No real credentials committed or hardcoded. |
| INV-4 | `docker-compose.yml:28-34` | Diff inspection | `renderer` remains commented out; no `auth-service` JWT/RBAC wiring added. |
| OKR-1 | See REQ-01, REQ-05 rows above | `req01_*`, `req05_dryRunSkipsMetaCallsAndSchedulerLeavesJobApproved` | Story 1 slice verified (env wiring + dry-run scheduled flow); live unattended post proved in Story 2. |
| OKR-2 | See REQ-02, REQ-03, REQ-04, REQ-05, REQ-17, REQ-18 rows above | `.\gradlew.bat test` (`27/27` pass) | Story 1 slice verified (HTTPS guard, child/parent polling, idempotent container/media resume, dry-run, token-expiry warning). |

## Verification Commands

- `.\gradlew.bat test` (in `insta-api/`, post-fix): `BUILD SUCCESSFUL in 42s` — **27 tests, 0 failures, 0 errors, 0 skipped** (`InstaApiApplicationTests`: 1, `InstagramPublisherServiceTests`: 19, `PipelineFeatureTests`: 7).
- `docker compose --env-file .env.example config --quiet`: exited `0`.
- **NOT VERIFIED (live external):** Meta Graph API `v25.0` live endpoint acceptance and Resilience4j `@Retry` AOP proxying under Spring Boot `4.1.0` + `resilience4j-spring-boot3:2.2.0` (verified in Story 2 live testing).

## Review

- **Level:** `medium` (fresh read-only `research` subagent; session model fallback, no custom `review_model` set).
- **Verdict:** 0 Critical/High; 1 Medium and 2 Low findings confirmed and fixed in one pass:
  1. **[Medium]** Missing `instagramMediaId` guard allowed duplicate `media_publish` if a crash happened between saving `instagramMediaId` and saving `JobStatus.PUBLISHED` — added early return when `instagramMediaId` is non-blank plus unit test `req04_skipsDuplicatePublishWhenInstagramMediaIdAlreadyPersisted`.
  2. **[Low]** Stale `v19.0` fallback in `AnalyticsService.java` and stale `app.scheduling.enabled=true` in `automation_spec.md` §3D — reused `InstagramProperties.DEFAULT_API_URL` and updated §3D to `SCHEDULING_ENABLED=true`.
  3. **[Low]** Unused `Environment` field in `InstagramPublisherServiceTests.java` and redundant `TooManyRequests` catch block in `InstagramPublisherService.java` — removed both.
- **Rejected findings:** None.
- **Informational notes (carried forward to Story 2 live testing):**
  - Keeping dry-run jobs in `APPROVED` means `PublisherScheduler` re-logs `[DRY RUN]` every 60s while `SCHEDULING_ENABLED=true` and `INSTAGRAM_DRY_RUN=true`.
  - Verify Resilience4j `@Retry` proxy behavior under Spring Boot `4.1.0` during Story 2.

## Follow-ups (Resolved)

- **Pre-existing URI template expansion hazard in `InstagramPublisherService`:** Switched all four `uriBuilder` calls (`waitForContainerReady`, `createItemContainer`, `createCarouselContainer`, `publishContainer`) to parameterized query placeholders (`queryParam(..., "{param}")` + `build(Map.of(...))`) so braces (`{...}`), `&`, and `#` in captions or query values are percent-encoded safely. Reproduced failure first (`IllegalArgumentException` on caption with braces), then re-verified with `createCarouselContainerSafelyEncodesBracesAndSpecialCharsInCaption` and full `.\gradlew.bat test` (`27/27` pass).

## Notes

- `Ruling: Default INSTAGRAM_API_URL set to https://graph.facebook.com/v25.0 (released Feb 2026, sunset July 2028) - replaces aging v19.0 while staying env-overridable - if Meta rejects v25.0 for the app, override INSTAGRAM_API_URL in .env.`
- `Ruling: Dry-run short-circuits before checking Meta credentials - allows local dry-run validation of HTTPS URLs and caption formatting without risking live tokens - credentials are still enforced as soon as INSTAGRAM_DRY_RUN=false.`
- Note: `tickets.py mark` hit a Windows sandbox rename lock (`[WinError 5] Access is denied` on `.tk-*` temp file), so `status: built` was written directly in this result file frontmatter.
