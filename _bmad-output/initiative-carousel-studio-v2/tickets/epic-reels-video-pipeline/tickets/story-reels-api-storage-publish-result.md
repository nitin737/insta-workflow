---
title: "Add Flyway V4, streaming video storage, Reel generation/repurpose/upload APIs, and REELS Meta publishing"
ticket: "2"
status: built
interactive: true
review: "medium"
baseline_revision: "e812c0ce00d7f3604097b8a39f39534ac3c8d2a6"
---

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E04-REQ-01 | `insta-api/src/main/java/com/instaworkflow/api/dto/MediaFormat.java:20-77`; `insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java:120-210` | `.\insta-api\gradlew.bat -p insta-api test` (`ReelsApiStorageAndPublishTests.req01_03_15_*`, `SingleImageAndStoryFormatsTests.req02_*`) | Exit `0` (176/176 passed); `REEL` defaults/locks `9:16`, `REEL` with `1:1`/`4:5` returns `400` without creating jobs. |
| E04-REQ-02 | `insta-api/src/main/java/com/instaworkflow/api/controller/ReelsController.java:17-37`; `insta-api/src/main/java/com/instaworkflow/api/service/VideoRendererClient.java:99-133` | `ReelsApiStorageAndPublishTests.req02_audioTracksEndpointProxiesCatalogAndReturns503WhenUnreachable` | Passed; returns `200` track array when healthy and `503 {"error": ...}` when unreachable. |
| E04-REQ-03 | `insta-api/src/main/java/com/instaworkflow/api/service/ReelStoryboardService.java:46-57`; `insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java:180-220` | `ReelsApiStorageAndPublishTests.req01_03_15_reelGenerationValidationAndCarouselResponseFields` | Passed; `targetDurationSeconds` `2`/`61` return `400`; valid `REEL` returns `202` async (`200` `?sync=true`) with `tenantId: 1`. |
| E04-REQ-04 | `insta-api/src/main/java/com/instaworkflow/api/service/ReelStoryboardService.java:59-165`; `insta-api/src/main/resources/prompts/reel-storyboard-prompt.st` | `ReelsApiStorageAndPublishTests.req04_freshStoryboardClampsScenesDurationsFencesAndHeadlinesAndFailsOnMalformedJson` | Passed; clamps `3–8` scenes, `2.0–8.0s` each, strips markdown fences, caps headlines at `100` chars, rejects malformed JSON. |
| E04-REQ-08 | `insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java:295-405`; `insta-api/src/main/java/com/instaworkflow/api/service/ReelStoryboardService.java:171-249` | `ReelsApiStorageAndPublishTests.req08_repurposeToReelIsDeterministicZeroLlmAsync202AndRejectsInvalidSources` | Passed; `202 Accepted` with `0` LLM calls, `sourceJobId`, `tenantId: 1`; cross-tenant returns `404`; non-terminal status returns `400` with `0` rows added. |
| E04-REQ-09 | `insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java:785-945`; `insta-api/src/main/java/com/instaworkflow/api/service/VideoRendererClient.java:70-78,265-285`; `CloudinaryStorageService.java:32-46`; `LocalStorageService.java:26-44` | `ReelsApiStorageAndPublishTests.req09_*`; `GenerationUploadEndpointTests` | Passed; invalid MP4 / 2 files return `400` with `0` storage calls; `saveVideo(Path, String)` uses `File` + `resource_type: "video"`; `LocalStorageService` streams via `Files.copy`; partial failures clean up cover via `deleteImage` (including `IllegalArgumentException`); unreachable probe returns `503`. |
| E04-REQ-10 | `insta-api/src/main/java/com/instaworkflow/api/service/InstagramPublisherService.java:195-330` | `ReelsApiStorageAndPublishTests.req10_11_reelDryRunAccountIsolationAndLiveMetaPollingAndErrorRetention` | Passed; active `dryRun=true` stays `APPROVED` with `0` `media_publish` calls; expired linked account transitions to `PUBLISH_FAILED` with redacted error. |
| E04-REQ-11 | `insta-api/src/main/java/com/instaworkflow/api/service/InstagramPublisherService.java:225-260,415-465` | `ReelsApiStorageAndPublishTests.req10_11_*` | Passed; live posts `media_type=REELS`, `share_to_feed=true`, `cover_url`, persists `instagramContainerId` before polling (`30 × 5s` config), retains container ID on `ERROR`. |
| E04-REQ-12 | `insta-api/src/main/java/com/instaworkflow/api/service/VideoRendererClient.java:135-185` | `ReelsApiStorageAndPublishTests.req12_videoRendererClientRetriesOnceOn429After10sAndNamesWorkerOnFailure` | Passed; `429` sleeps `10_000ms` and retries once; double `429` throws `VideoRendererUnavailableException` naming `video-renderer`. |
| E04-REQ-15 | `insta-api/src/main/resources/db/migration/V4__reels_video_pipeline.sql`; `Job.java`; `GenerationController.CarouselResponse` | `ReelsApiStorageAndPublishTests.req15_flywayV4ColumnsAndSeparateUploadLimitBindingsExist` + `req01_03_15_*` | Passed; Flyway `V1`–`V4` validate cleanly under `ddl-auto=validate` on H2 `MODE=PostgreSQL`; 6 nullable video fields exposed on `CarouselResponse`; `MAX_VIDEO_UPLOAD_SIZE` (`50MB`) bound separately from `MAX_UPLOAD_FILE_SIZE` (`15MB`). |
| Cross-service frame fix | `video-renderer/src/render.js:102-125`; `insta-api/src/main/java/com/instaworkflow/api/service/ReelRenderingService.java:268-276` | `npm --prefix video-renderer test`; `ReelsApiStorageAndPublishTests.reelRenderingRewritesUniqueWrapperIdsAndPageCountersAndDeletesSidecarArtifact` | `video-renderer` `17/17` passed; unique `slide-N-wrap` / `slide-N` IDs and `N / 3` counters asserted, `deleteArtifact` verified in `finally`. |
| Live E2E runtime check | `renderer` (`:3001`) -> `video-renderer` (`:3002`) -> PostgreSQL 16 -> Cloudinary Free upload | NOT VERIFIED | Mocked `RestClient` / `MockRestServiceServer` / H2 used in tests; live cross-service MP4 capture & PostgreSQL 16 migration not executed here. |

## Review

- **Level:** `medium` (independent read-only `research` subagent two-pass review; fallback to default host subagent).
- **Initial verdict:** `fail` — 6 verified findings (1 critical, 1 high, 2 medium, 2 low).
- **All 6 findings fixed in commit `1c8eef9`:**
  1. **Critical:** `ReelRenderingService` rewrote only `id="slide-1"` while `video-renderer/src/render.js` hid all `.slide-wrapper` elements not matching `target` directly (blank frames). Fixed `render.js` to resolve `target.closest('.slide-wrapper') ?? target` and updated `ReelRenderingService` to rewrite `id="slide-1-wrap"` -> `id="slide-N-wrap"`.
  2. **High:** `SimpleClientHttpRequestFactory` defaulted `bufferRequestBody=true`, buffering up to 50 MB MP4 multipart uploads in heap. Switched `VideoRendererClient.buildRestClient` to `JdkClientHttpRequestFactory` (`HTTP_1_1`, 5s connect / 120s read). Note: Spring Framework 7 removed `setBufferRequestBody(boolean)`.
  3. **Medium:** `validateAndReadSingleJpegFile` called `file.getBytes()` before checking the 8 MB JPEG limit. Added `file.getSize()` checks before reading bytes.
  4. **Medium:** `createUploadedReelJob` skipped `cleanupUploadedReelAssets` on `IllegalArgumentException`. Added cleanup call before rethrowing.
  5. **Low:** Rendered Reel scenes showed `1 / 1` counters. Rewrote `>1 / 1<` to `>slideNum / total<` in `ReelRenderingService`.
  6. **Low:** Unreachable `video-renderer` on `/upload` returned `500` instead of `503`. Propagated `VideoRendererUnavailableException` and mapped to `503` in `GenerationController.uploadCarousel`.
- **Rejected findings:** none.
- **Unrelated working-tree note:** `insta-api/build.gradle` has an unrelated local modification removing the GraalVM native plugin; left untouched and uncommitted.
