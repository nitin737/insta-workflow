---
id: 2
type: story
title: "Add Flyway V4, streaming video storage, Reel generation/repurpose/upload APIs, and REELS Meta publishing"
parent: "epic-reels-video-pipeline"
covers: ["E04-REQ-01", "E04-REQ-02", "E04-REQ-03", "E04-REQ-04", "E04-REQ-08", "E04-REQ-09", "E04-REQ-10", "E04-REQ-11", "E04-REQ-12", "E04-REQ-15"]
okrs: ["OKR-4"]
invariants: ["INV-2", "INV-4", "INV-5", "INV-6", "INV-7"]
context:
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-reels-video-pipeline/arch-epic-reels-video-pipeline/arch-epic-reels-video-pipeline.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-reels-video-pipeline/arch-epic-reels-video-pipeline/contract.yaml
  - insta-api/src/main/resources/db/migration/V3__single_image_and_story_formats.sql
  - insta-api/src/main/java/com/instaworkflow/api/entity/Job.java
  - insta-api/src/main/java/com/instaworkflow/api/dto/MediaFormat.java
  - insta-api/src/main/java/com/instaworkflow/api/dto/GenerationRequest.java
  - insta-api/src/main/java/com/instaworkflow/api/dto/RepurposeRequest.java
  - insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java
  - insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/RenderingService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/CodeValidationService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/InstagramPublisherService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/PublisherScheduler.java
  - insta-api/src/main/java/com/instaworkflow/api/service/storage/StorageService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/storage/CloudinaryStorageService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/storage/LocalStorageService.java
after: [1, "epic-multi-account-publishing", "epic-single-image-story-formats"]
refined: false
hitl: false
risk: high
---

# Add Flyway V4, streaming video storage, Reel generation/repurpose/upload APIs, and REELS Meta publishing

## Description

Wire `insta-api` end-to-end to the `video-renderer` sidecar from Story `4.1` so operators can generate fresh Reels, deterministically repurpose existing carousel decks, upload compliant MP4s directly, and publish Reels safely through `E02`'s per-account credentials:

- **Schema & storage:** Add Flyway `V4__reels_video_pipeline.sql` (nullable video/probe columns on `jobs`), expose them on `CarouselResponse`, and add streamed `saveVideo(Path, String)` / `deleteVideo(String)` on `StorageService` (avoiding 50 MB `byte[]` on the JVM heap).
- **Generation, repurpose & upload:** Open `MediaFormat.REEL` (locked `9:16`), add `GET /api/v1/reels/audio-tracks`, build `ReelStoryboardService` (LLM for fresh prompts, deterministic zero-LLM mapping for carousel repurpose returning `202 Accepted`), build `VideoRendererClient` + `ReelRenderingService` (`429` retry once after `10s`, temp-file cleanup), and probe direct MP4 uploads (`<= 50 MB`) before storage.
- **Meta `REELS` publishing:** Dispatch `REEL` in `InstagramPublisherService.publish(Job)` with pre-flight probe/HTTPS/size checks, `dryRun=true` safety (`INV-5`), account-routed credential isolation (`INV-4`), `share_to_feed=true`, and `30 × 5s` (`150s`) container polling.

## Requirements

- **E04-REQ-01 — Reel format selection and aspect lock (`INV-6`, `INV-7`):** `insta-api` shall accept `REEL` as a `mediaFormat` value with `aspectRatio` defaulted and locked to `9:16` (`1080×1920`) on `POST /api/v1/carousels`, `POST /api/v1/carousels/upload`, and `POST /api/v1/carousels/{jobId}/repurpose`. IF a `REEL` request specifies any other aspect ratio, THEN `insta-api` shall return `400 Bad Request` with `{"error": "..."}` without creating a job or calling storage/LLM.
- **E04-REQ-02 — Audio track catalog discovery (`MVP INV-5`):** `insta-api` shall expose `GET /api/v1/reels/audio-tracks` proxying `video-renderer`'s `GET /audio-tracks`. IF `video-renderer` is unreachable, THEN `insta-api` shall return `503 Service Unavailable` with `{"error": "..."}`.
- **E04-REQ-03 — Duration bounds and async creation (`INV-7`):** WHEN an operator submits a fresh `REEL` generation request, `insta-api` shall validate optional `targetDurationSeconds` to `3`–`60` seconds (default `20`), persist `tenant_id`, and return `202 Accepted` for asynchronous rendering (supporting `?sync=true` for tests). IF `targetDurationSeconds` is outside `3`–`60`, THEN `insta-api` shall return `400 Bad Request`.
- **E04-REQ-04 — Bounded fresh Reel storyboard:** `ReelStoryboardService` shall generate fresh `REEL` storyboards containing `3`–`8` scenes (each clamped to `2.0`–`8.0` seconds, total `3.0`–`60.0` seconds), strip markdown code fences from any code snippets (reusing `CodeValidationService` fence stripping), and cap headlines at `100` characters. IF the model returns malformed or empty output, THEN `insta-api` shall mark the job `FAILED` with a redacted error message.
- **E04-REQ-08 — Deterministic carousel-to-Reel repurposing (`INV-7`):** WHEN `POST /api/v1/carousels/{jobId}/repurpose` receives `targetFormat: "REEL"` for a `COMPLETED`, `APPROVED`, or `PUBLISHED` `CAROUSEL` job, `insta-api` shall build the storyboard deterministically from `source.carouselJson` with zero LLM calls, persist `sourceJobId = jobId` and `tenantId = effectiveTenantId` (matching `source.tenantId` scoping), dispatch async rendering, and return `202 Accepted` (`SINGLE_IMAGE`/`STORY` remain `201 Created`). IF `jobId` is missing/cross-tenant (`404`), lacks renderable slides (`400`), or has invalid routing (`400`), THEN `insta-api` shall return `{"error": "..."}` without inserting rows.
- **E04-REQ-09 — Pre-upload MP4 validation and storage cleanup (`AD-14`):** WHEN `POST /api/v1/carousels/upload` receives `mediaFormat=REEL`, `insta-api` shall require exactly `1` MP4 file (`<= 50 MB` via `MAX_VIDEO_UPLOAD_SIZE=50MB`, `MAX_UPLOAD_REQUEST_SIZE=60MB`, optional `cover` JPEG/PNG) and validate its `VideoProbe` via `video-renderer` `POST /probe` before uploading via `StorageService.saveVideo(Path, String)`. IF probe validation fails OR rendering/storage fails partway through (e.g. MP4 fails after cover uploaded), THEN `insta-api` shall call best-effort cleanup (`deleteImage`/`deleteVideo`), delete local temp files and sidecar artifacts, and return an explicit error with zero orphaned assets.
- **E04-REQ-10 — Account-routed `REELS` publishing and dry-run safety (`INV-4`, `INV-5`):** `InstagramPublisherService.publish(Job)` shall resolve `REEL` credentials solely through `InstagramCredentialResolver` (zero global fallback for linked jobs), validate HTTPS `videoUrl` (and HTTPS `coverUrl` if present), `1080×1920`, `h264`/`aac`, `3`–`60s`, and `<= 50 MB` pre-flight, and skip Meta's `media_publish` endpoint while `INSTAGRAM_DRY_RUN=true`. IF linked account credentials are missing, expired, or disconnected, THEN `PublisherScheduler` shall transition the job to `PUBLISH_FAILED` with a redacted `errorMessage` (including under `dryRun=true`).
- **E04-REQ-11 — Live `REELS` container polling and failure handling (`INV-2`, `INV-4`, `AD-11`):** In live mode, `InstagramPublisherService` shall post `media_type=REELS`, `video_url`, `caption`, optional `cover_url`, and `share_to_feed=true` to `/{ig-user-id}/media`, persist `instagramContainerId` immediately, and poll container status up to `30` attempts every `5s` (`150s` ceiling) before calling `/{ig-user-id}/media_publish` (preserving `instagramMediaId` idempotent short-circuiting). IF Meta returns `ERROR`, `EXPIRED`, or times out, THEN `insta-api` shall retain `instagramContainerId`, transition the job to `PUBLISH_FAILED` with a redacted error message, and support idempotent retry.
- **E04-REQ-12 — Worker busy retry and unavailability error:** IF `video-renderer` responds `429` busy on `POST /render-reel`, THEN `VideoRendererClient` shall retry once after `10s`. IF `video-renderer` remains busy or unreachable, THEN `insta-api` shall mark the job `FAILED` with an explicit error message naming `video-renderer`.
- **E04-REQ-15 (OKR-4) — Flyway `V4` schema & `VideoProbe` persistence (`AD-12`):** `insta-api` shall execute `V4__reels_video_pipeline.sql` adding nullable `video_url`, `cover_url`, `duration_seconds`, `video_size_bytes`, `audio_track_id`, and `reel_spec_json` columns on `jobs` (validating cleanly under `ddl-auto=validate` on H2 `MODE=PostgreSQL` and PostgreSQL), expose those 6 nullable fields additively on `CarouselResponse`, persist the verified `VideoProbe` + `renderDurationMs` inside `reel_spec_json`, and log the `[DRY RUN]` validation summary (`INV-5`).

## Invariants & Boundaries

- Binding invariants: `INV-2` (secret redaction), `INV-4` (account-routed publishing), `INV-5` (dry-run safety across formats), `INV-6` (legacy carousel preservation), `INV-7` (future tenant readiness)
- Must not change: Existing `CAROUSEL`, `SINGLE_IMAGE`, and `STORY` generation, upload, synchronous `201` repurpose, or publishing behavior; `V1`–`V3` Flyway migrations; `renderer/` (`:3001`) or `carousel-maker-ui/`.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E04-REQ-01 / 03 / 15 | Fresh H2 `MODE=PostgreSQL` boot; `REEL` with `1:1`, duration `2`/`61`, valid `20` | Flyway `V1`–`V4` apply under `ddl-auto=validate`; `REEL`+`1:1` and out-of-range duration return `400`; valid `REEL` returns `202` with `aspectRatio: "9:16"` and `tenantId: 1`; `CarouselResponse` includes 6 nullable video fields | `insta-api` tests |
| E04-REQ-02 | `GET /api/v1/reels/audio-tracks` healthy vs. unreachable `video-renderer` | Healthy returns `200` array; unreachable returns `503 {"error": ...}` | `insta-api` controller tests |
| E04-REQ-04 / 08 | Fresh `REEL` LLM storyboard (valid + malformed + >100-char headline); `/repurpose` `REEL` from `COMPLETED` `CAROUSEL` | Fresh clamps `3–8` scenes / `2–8s` / fences / `100`-char headline and fails cleanly on malformed JSON; `/repurpose` returns `202` with `0` LLM calls, `sourceJobId`, and `tenantId` (`404`/`400` on invalid) | `insta-api` service/controller tests |
| E04-REQ-09 / 12 | Upload invalid MP4 / 2 files / `> 50 MB`; `video-renderer` returns `429` then `200`, or `429` twice; storage failure after cover | Invalid upload returns `400` with `0` storage calls; `429` retries once after `10s`; double `429`/unreachable marks `FAILED` naming `video-renderer`; partial storage failure triggers `deleteImage`/temp cleanup | `insta-api` unit/integration tests |
| E04-REQ-10 / 11 | `REEL` `dryRun=true` (active + expired/disconnected account) & live `MockRestServiceServer` (`REELS` poll `FINISHED` / `ERROR` / timeout) | Dry-run logs validated summary with `0` `media_publish` calls; broken linked account transitions to `PUBLISH_FAILED` (redacted); live posts `media_type=REELS`, `share_to_feed=true`, persists container ID before poll, retains on `ERROR`/timeout | `insta-api` publisher/isolation tests |

Verify: Run `.\insta-api\gradlew.bat -p insta-api test`; confirm Flyway `V1`–`V4` validate cleanly and zero regressions occur on `E01`/`E02`/`E03` suites (exit `0`).

## References

- parent — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-reels-video-pipeline/epic-reels-video-pipeline.md`, section Requirements
- architecture — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-reels-video-pipeline/arch-epic-reels-video-pipeline/arch-epic-reels-video-pipeline.md`, sections Story seam contracts §§2–3, Data schema and migrations, AI and probabilistic boundaries, Invariants and decisions (`AD-10`–`AD-15`)
- contract — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-reels-video-pipeline/arch-epic-reels-video-pipeline/contract.yaml`
- v3-migration — `insta-api/src/main/resources/db/migration/V3__single_image_and_story_formats.sql`

## Notes

- High-risk extra check (`risk: high`): Verify `CloudinaryStorageService.saveVideo(Path, String)` uses `resource_type: "video"` with a `File` (never loading a 50 MB `byte[]` into heap) and verify `LocalStorageService` streams/copies to `./output/<fileName>.mp4` plus `deleteVideo` removes it. Test `MAX_VIDEO_UPLOAD_SIZE` binding separately from `MAX_UPLOAD_FILE_SIZE` (`15MB` image cap).
- Note: Use `TIMESTAMP WITH TIME ZONE` / standard SQL types in `V4__reels_video_pipeline.sql` compatible with both H2 `MODE=PostgreSQL` and PostgreSQL 16 (matching `V1`–`V3` precedent).
