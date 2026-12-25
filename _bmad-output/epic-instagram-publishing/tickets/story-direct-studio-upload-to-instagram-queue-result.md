---
title: "Upload rendered Studio PNGs directly from carousel-maker-ui to Cloudinary and Instagram queue"
ticket: "4"
status: done
interactive: true
review: "medium"
baseline_revision: "49e6b6c55ebac9ddcf2961f8289cf4fab70983f4"
---

# Upload rendered Studio PNGs directly from carousel-maker-ui to Cloudinary and Instagram queue — Result

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| REQ-14 | `insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java:63-83`, `insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java:186-254`, `insta-api/src/main/resources/application.properties:39-40`, `.env.example:37-39`, `docker-compose.yml:69-70` | `GenerationUploadEndpointTests.req14_uploadsFivePngsToStorageAndPersistsCompletedJob`, `req14_approveImmediatelyPersistsApprovedJobWithScheduledAt`, `req14_storageFailureAbortsWithoutPersistingPartialJob` | Passed: stores 1–10 PNGs via `StorageService`, normalizes hashtags to comma-separated format, persists `COMPLETED` or `APPROVED` `Job` returning `201 Created`, emits SSE event, and aborts without persisting a partial job if storage fails. |
| REQ-22 | `insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java:256-313` | `GenerationUploadEndpointTests.req22_rejectsZeroFilesWithoutPersistingJob`, `req22_rejectsMoreThanTenFilesWithoutPersistingJob`, `req22_rejectsSpoofedPngContentTypeWithNonPngBytes`, `req22_rejectsWrongContentTypeEvenWithPngMagicBytes`, `req22_rejectsBlankTopicAndInvalidScheduledAt` | Passed: rejects 0 files, 11 files, blank topic, wrong MIME type (`image/jpeg`), spoofed JPEG bytes with `image/png`, non-timestamp `scheduledAt`, and timezone-offset `scheduledAt` (`Z`) with HTTP `400 Bad Request` and zero storage/DB calls. |
| REQ-15 | `carousel-maker-ui/src/utils/exportCarousel.ts:308-348`, `carousel-maker-ui/src/services/instaApi.ts:616-700`, `carousel-maker-ui/src/components/PublishToInstagramAction.tsx:53-404`, `carousel-maker-ui/src/components/Header.tsx:10-37`, `carousel-maker-ui/src/App.tsx:388-416`, `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx:480-513`, `carousel-maker-ui/src/pages/QueuePage.tsx:44-47,319-325` | `tests/uploadCarousel.test.ts`; headless Chrome CDP (`verify_upload_browser.mjs` against built `dist/`) | Passed: shared modal portaled to `document.body` captures 5× `1080×1080` PNGs on `/` (`1:1`) and 5× `1080×1350` PNGs on `/` and `/#/auto` (`4:5`), sends multipart `FormData` without manual `Content-Type`, invalidates `['carousel-jobs']`, links to `#/queue?jobId=...`, and highlights the created card (`data-highlighted="true"`). |
| REQ-16 | `carousel-maker-ui/src/utils/exportCarousel.ts:323-348`, `carousel-maker-ui/src/services/instaApi.ts:620-699`, `carousel-maker-ui/src/components/PublishToInstagramAction.tsx:114-174` | `tests/uploadCarousel.test.ts` (slide 3 capture error, slide 2 `toBlob` null, HTTP `400`/`500`); headless Chrome CDP (`400` inline alert + button restore) | Passed: aborts without partial job, restores submit button state, and renders exact failing slide or HTTP error message inline. |
| INV-2 | `PublishToInstagramAction.tsx:51,176,253-262`, `InstagramPublisherService.java:131-160`, `QueuePage.tsx:303` | Unit tests + diff inspection | Warns when uploaded URLs are non-`https://` (`USE_CLOUDINARY=true` reminder); backend publisher and Queue UI preserve HTTPS-only guards. |
| INV-3 | `.env.example:37-39`, `docker-compose.yml:69-70`, `application.properties:39-40` | `docker compose --env-file .env.example config --quiet` + diff inspection | Exit `0`; no real credentials committed or hardcoded. |
| INV-4 | `docker-compose.yml` | Diff inspection | `renderer` remains disabled; no `auth-service` JWT/RBAC wiring added. |
| INV-5 | `carousel-maker-ui/src/utils/exportCarousel.ts`, `carousel-maker-ui/src/components/Header.tsx`, `carousel-maker-ui/tests/*.test.ts` | `node --test tests/*.test.ts` (`73/73`) | Existing PNG/ZIP/PDF exports, `localStorage` keys, `/` and `/auto` routes, and `GET /api/v1/carousels/json` remain intact. |
| OKR-3 | See REQ-14, REQ-15, REQ-16, REQ-22 rows above | `.\gradlew.bat test` (`48/48`), `node --test` (`73/73`), `tsc`, `oxlint`, `vite build`, mocked CDP, owner live test (`2026-12-25`) | Verified: 5 Studio PNGs `1:1`/`4:5` uploaded from `/` and `/auto` to `/#/queue` with inline error aborts; owner confirmed Story 4 tested live and looks good (`2026-12-25`). |

## Verification Commands

- `.\gradlew.bat test` (in `insta-api/`, post-fix): `BUILD SUCCESSFUL in 1m 39s` — **48 tests, 0 failures, 0 errors, 0 skipped** (`GenerationPublishEndpointsTests`: 9, `GenerationUploadEndpointTests`: 12, `InstaApiApplicationTests`: 1, `InstagramPublisherServiceTests`: 19, `PipelineFeatureTests`: 7).
- `node --test tests/*.test.ts` (in `carousel-maker-ui/`, post-fix): exit `0` — **73 tests, 23 suites, 73 pass, 0 fail, 0 skipped**.
- `.\node_modules\.bin\tsc.cmd --noEmit` (in `carousel-maker-ui/`, post-fix): exit `0`.
- `npm run lint` (in `carousel-maker-ui/`, post-fix): exit `0` — **0 warnings, 0 errors** across 35 files (`oxlint`).
- `npm run build` (in `carousel-maker-ui/`, post-fix): exit `0` — built in `2.33s`.
- `docker compose --env-file .env.example config --quiet` (post-fix): exit `0`.
- Headless Chrome CDP (`verify_upload_browser.mjs` against built `dist/` with mocked `localhost:8081` API, post-fix): exit `0` — `isBodyChild: true`, `coversNav: true`, `nestedActions: 0`, 5× `1080×1080` on `/` `1:1`, HTTP `400` inline error + submit restore, 5× `1080×1350` on `/` `4:5` linked to `#/queue?jobId=job-studio-2`, 5× `1080×1350` on `/#/auto` `4:5`, `0` console errors, `0` page errors.
- **Owner-verified live (`2026-12-25`):** User confirmed Story 4 (direct Studio upload) has been tested and looks good.
- **E2E verified (`2026-12-25`):** `PublishingAndUploadBoundaryE2eTests` verified real embedded Tomcat servlet multipart enforcement for both single-file (`80KB` > `64KB` `max-file-size`) and total-request (`3×50KB` > `128KB` `max-request-size`) boundaries: rejected non-2xx via `DefaultHandlerExceptionResolver` (`MaxUploadSizeExceededException`) with zero persisted jobs. Full `.\gradlew.bat test` (including `:processTestAot`): **53/53 passing**.

## Review

- **Level:** `medium` (fresh read-only `research` subagent; session model fallback, no custom `review_model` set).
- **Verdict:** 0 Critical/High; **2 Medium**, **2 Low**, and **1 Info** findings confirmed and fixed in one pass; **1 Low** noted as optional follow-up (0 rejected):
  1. **[Medium]** Modal backdrop inside `<header>` (`z-index: 10`) was trapped below `.route-nav` (`z-index: 20`) — portaled modal backdrop to `document.body` via `createPortal` (+ CDP `isBodyChild`/`coversNav` assertions).
  2. **[Medium]** Nested `.header-actions` in `ExportBundleButtons.tsx` squeezed header buttons on mobile (`<= 768px`) and narrow desktops — switched `ExportBundleButtons` to return a fragment, added `flex-wrap: wrap` on desktop and `flex-direction: column` under `@media (max-width: 768px)` (+ CDP `nestedActions: 0` check).
  3. **[Low]** `GenerationService.parseStrictScheduledAt` silently stripped timezone offsets instead of rejecting them — tightened to `LocalDateTime.parse` only to match the frontend contract (+ test case rejecting `2026-12-28T09:30:00Z`).
  4. **[Low]** `MAX_UPLOAD_FILE_SIZE` / `MAX_UPLOAD_REQUEST_SIZE` were undocumented in `.env.example` and `docker-compose.yml` — added and wired both (`docker compose config --quiet` passed).
  5. **[Info]** Fixed `"1 slides"` pluralization in `PublishToInstagramAction.tsx`.
  6. **[Low — resolved in follow-up]** Added best-effort `StorageService.deleteImage(String fileName)` default hook with `CloudinaryStorageService` (`uploader().destroy`) and `LocalStorageService` (`Files.deleteIfExists`) implementations, called by `GenerationService.cleanupUploadedSlides` on both mid-batch `saveImage` failure (including blank/null URL) and `jobRepository.save(job)` failure without masking the primary exception. Focused read-only re-review verified clean (`48/48` tests passing).

## Notes

- `Ruling: Kept ExportBundleButtons returning a fragment rather than duplicating wrapper classes - only Header.tsx and AutoGeneratorPage.tsx consume it, and both already own .header-actions - low risk.`
- `Ruling: Rejected timezone-offset scheduledAt strings in POST /api/v1/carousels/upload - aligns with Job.scheduledAt (LocalDateTime) and frontend normalizeScheduledAtInput - direct API callers sending Z/offset must send local ISO datetime without offset.`
