---
title: "Format-aware Meta publishing and carousel repurposing API"
ticket: 2
status: built
interactive: true
review: medium
baseline_revision: "4e0203545e883ec90c601c2032d432deb360d943"
---

## Summary

Added format-aware Meta Graph API publishing (`InstagramPublisherService.publish(Job)`), switched `PublisherScheduler` to call `publish(job)` while preserving `publishCarousel(job)` as a delegating method, added strict single-frame HTTPS JPEG pre-flight validation and dry-run summaries (`OQ-3`, `INV-5`), and exposed `POST /api/v1/carousels/{jobId}/repurpose` (`201 Created`) to create linked `SINGLE_IMAGE` or `STORY` jobs carrying `sourceJobId` from either legacy 5-slide or polymorphic `slides[]` carousels (`OKR-3`, `INV-7`).

Ruling: When `POST /api/v1/carousels/{jobId}/repurpose` supplies `instagramAccountId` without `brandKitId`, do not inherit `source.brandKitId` - avoids a false `400` mismatch when `RepurposeModal` (Story `3.3`) overrides the target account for a kit-linked carousel - cost if wrong: caller must pass `brandKitId` explicitly to preserve it alongside an account override.
Ruling: `validateSingleFrameJpegUrl` rejects any explicit non-`.jpg`/`.jpeg` path extension (e.g., `.png`, `.webp`, `.gif`) while allowing extensionless CDN HTTPS URLs without issuing outbound HTTP `HEAD` requests in pre-flight/dry-run - keeps dry-run offline-safe and avoids unrequested calls - cost if wrong: an extensionless URL serving non-JPEG bytes fails at Meta instead of pre-flight.

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E03-REQ-05 | `insta-api/src/main/java/com/instaworkflow/api/service/InstagramPublisherService.java:78-246,356-403`, `insta-api/src/main/java/com/instaworkflow/api/service/PublisherScheduler.java:52-77` | `.\insta-api\gradlew.bat -p insta-api test` (`FormatAwarePublishAndRepurposeTests.req05_*`, `InstagramPublisherServiceTests.*`, `GenerationPublishEndpointsTests.*`) | PASS — `CAROUSEL` (and null/blank) runs legacy item/parent flow unchanged; `SINGLE_IMAGE` posts `image_url`+`caption` without `is_carousel_item`/`media_type`; `STORY` posts `media_type=STORIES`+`image_url` with zero `caption`/sticker params; both persist `instagramContainerId` before polling and `instagramMediaId` on publish. Live Meta Graph API call: NOT VERIFIED (dry-run only; no live Meta credentials). |
| E03-REQ-06 | `insta-api/src/main/java/com/instaworkflow/api/service/InstagramPublisherService.java:181-196,260-277` | `.\insta-api\gradlew.bat -p insta-api test` (`FormatAwarePublishAndRepurposeTests.req06_*`) | PASS — Rejects 2 URLs, `http://`, `.png`, `.png?v=1`, `.webp`, `.gif` pre-flight with `0` Meta calls; allows `.jpg`, `.jpeg`, and extensionless HTTPS URLs; `dryRun=true` logs account, `format`, `aspectRatio`, URL, `size=1`, and `omitted (OQ-3)` for `STORY` with `0` `media_publish` calls. |
| E03-REQ-07 | `insta-api/src/main/java/com/instaworkflow/api/service/InstagramPublisherService.java:178-193,248-258`, `insta-api/src/main/java/com/instaworkflow/api/service/PublisherScheduler.java:52-77` | `.\insta-api\gradlew.bat -p insta-api test` (`FormatAwarePublishAndRepurposeTests.req07_*`, `MultiAccountPublishingIsolationTests.*`) | PASS — Linked `STORY` jobs with disconnected/expired accounts fail closed to `PUBLISH_FAILED` with redacted `errorMessage` (including `dryRun=true`, zero global fallback); live `instagramMediaId` short-circuits before credential resolution; OAuth errors log redacted handle warnings without leaking tokens. |
| E03-REQ-08 | `insta-api/src/main/java/com/instaworkflow/api/dto/RepurposeRequest.java:1-12`, `insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java:185-202`, `insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java:258-420` | `.\insta-api\gradlew.bat -p insta-api test` (`FormatAwarePublishAndRepurposeTests.req08_*`) | PASS — Valid requests return `201 Created` carrying `sourceJobId`, `tenantId`, `mediaFormat`, `aspectRatio`, JPEG URL, and selected slide (legacy 5-slide and polymorphic `slides[]`); `STORY` clears `caption`/`hashtags`; missing or cross-tenant `jobId` returns `404`; blank `carouselJson`, `REEL`/`CAROUSEL`/unknown `targetFormat`, out-of-range `slideIndex`, invalid aspect combo, mismatched `brandKitId`/`instagramAccountId`, and offset `scheduledAt` return `400 {"error": ...}` with `0` rows inserted. |
| INV-2, INV-4, INV-5, INV-6, INV-7 | Full `insta-api` suite | `.\insta-api\gradlew.bat -p insta-api test` | PASS — `19` suites, `166` tests, `0` failures, `0` errors, `0` skipped. |
| OKR-3 | Format-aware publishing + `/repurpose` API | Full `insta-api` suite | PASS for Story `3.2` scope; UI & `docs/specs/automation_spec.md` §3A–3C close belong to Story `3.3`. |

## Review

- **Level:** `medium` (fresh read-only `research` subagent, default session model fallback).
- **Verdict:** No critical/high defects; 2 confirmed low-severity findings fixed in one pass (plus updating 2 legacy test stubs in `GenerationPublishEndpointsTests` to stub/verify `publisherService.publish(...)`), re-verified with full `insta-api` suite (`166/166` pass):
  1. **[LOW] Fixed:** `GenerationService.repurposeJob` loaded `source` without checking `effectiveTenantId`. Now throws `NoSuchElementException` (`404`) when `source.getTenantId() != null && !source.getTenantId().equals(effectiveTenantId)` and assigns `targetTenantId = effectiveTenantId`.
  2. **[LOW] Fixed:** `GenerationService.repurposeJob` propagated `MediaFormat.parseOrDefault` error messages mentioning `mediaFormat` instead of `targetFormat`. Now maps invalid/unsupported values to `Invalid 'targetFormat' value '...' . Supported values: SINGLE_IMAGE, STORY.`
- **Rejected findings:** None.
- **Unverified external items:** Live Meta Graph API v25.0 `SINGLE_IMAGE`/`STORY` container publishing (`USE_CLOUDINARY=true`, `INSTAGRAM_DRY_RUN=false`), runtime `CloudinaryStorageService` JPEG URL format, extensionless URL `Content-Type` probing, and `docs/specs/automation_spec.md` §3A–3C sync (Story `3.3`, `E03-REQ-12`).
