---
title: "E04 — Reels Video Pipeline: Epic Technical Design"
template: arch-epic
version: 1.0.0
status: final
created: "2026-12-27"
updated: "2026-12-27"
sources:
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-reels-video-pipeline/epic-reels-video-pipeline.md
  - _bmad-output/initiative-carousel-studio-v2/initiative-carousel-studio-v2.md
  - _bmad-output/initiative-carousel-studio-v2/prd-carousel-studio-v2.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/arch-epic-multi-account-publishing/arch-epic-multi-account-publishing.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-single-image-story-formats/epic-single-image-story-formats.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-single-image-story-formats/tickets/story-v3-schema-jpeg-story-frames.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-single-image-story-formats/tickets/story-format-aware-publish-repurpose-api.md
  - docs/specs/automation_spec.md
  - insta-api/build.gradle
  - insta-api/Dockerfile
  - insta-api/src/main/resources/application.properties
  - insta-api/src/main/resources/db/migration/V2__multi_account_publishing.sql
  - insta-api/src/main/java/com/instaworkflow/api/entity/Job.java
  - insta-api/src/main/java/com/instaworkflow/api/dto/MediaFormat.java
  - insta-api/src/main/java/com/instaworkflow/api/dto/DeckFormat.java
  - insta-api/src/main/java/com/instaworkflow/api/dto/GenerationRequest.java
  - insta-api/src/main/java/com/instaworkflow/api/dto/SlideBlock.java
  - insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java
  - insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/RenderingService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/InstagramPublisherService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/PublisherScheduler.java
  - insta-api/src/main/java/com/instaworkflow/api/service/storage/StorageService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/storage/CloudinaryStorageService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/storage/LocalStorageService.java
  - renderer/package.json
  - renderer/Dockerfile
  - renderer/src/server.ts
  - renderer/src/renderer/renderTemplate.tsx
  - docker-compose.yml
  - carousel-maker-ui/package.json
companions:
  - contract.yaml
---

# E04 — Reels Video Pipeline: Epic Technical Design

## Table of Contents

- [Context and inherited spine](#context-and-inherited-spine) — Owned `CAP-4`, `OKR-4`, inherited `INV-4`–`INV-7`, `MVP INV-1/2/5`, and settled `OQ-2`/`OQ-4`/`OQ-5`.
- [Codebase grounding](#codebase-grounding) — Live `insta-api`, `renderer`, `carousel-maker-ui`, and Docker Compose seams.
- [Story seam contracts](#story-seam-contracts) — `video-renderer` HTTP API, additive `insta-api` `REEL` endpoints, DTOs, and Java seams ([contract.yaml](./contract.yaml)).
- [Data schema and migrations](#data-schema-and-migrations) — Additive Flyway `V4` migration building on `E03` `V3`.
- [Component and state flows](#component-and-state-flows) — Fresh/repurposed Reel render pipeline, FFmpeg recipe, failure table, and `OKR-4` telemetry hooks.
- [AI and probabilistic boundaries](#ai-and-probabilistic-boundaries) — Deterministic vs. LLM split, storyboard validation, and fallback rules.
- [Invariants and decisions](#invariants-and-decisions) — Epic-local `AD-8`–`AD-15` bound to `OKR-4` and `INV-4`–`INV-7`.
- [Stack](#stack) — New `video-renderer` runtime, FFmpeg/ffprobe, and verified external caps.
- [Spine impact and deferred](#spine-impact-and-deferred) — Setup doc, spec sync, and details deferred to `bmad-agent-dev`.
- [Open questions](#open-questions) — Build-time track sourcing action item.
- [Assumptions](#assumptions) — Accepted defaults settled under finalization.

## Context and inherited spine

This epic implements **Reels video pipeline (`CAP-4`)** in [epic-reels-video-pipeline.md](../epic-reels-video-pipeline.md), targeting [prd-carousel-studio-v2.md](../../../prd-carousel-studio-v2.md#okrs) `OKR-4`:

- **Passable:** `>= 1` valid H.264/AAC MP4 (`9:16`, Meta-compliant duration) produced from both a fresh prompt and an existing deck, passing dry-run container validation.
- **Good:** `>= 1` unattended live Reel published via Graph API with audio/brand-kit outro and zero manual re-encoding (`<= 10%` terminal `PUBLISH_FAILED` rate across 10 consecutive runs).
- **Excellent:** Render p95 `< 90s` per 15–30s Reel with preview scrubbing inside Studio.

**Binding invariants (inherited verbatim):**
- From [prd-carousel-studio-v2.md](../../../prd-carousel-studio-v2.md#invariants):
  - **INV-4 — Account-routed publishing:** Publishing and insight fetches execute solely with the referenced `BrandKit` / `InstagramAccount` credentials, recording `PUBLISH_FAILED` when unavailable without global fallback.
  - **INV-5 — Dry-run safety across formats:** While `INSTAGRAM_DRY_RUN=true`, validate media URLs, format dimensions, codecs, and container payloads without calling Meta `media_publish` for `REEL`.
  - **INV-6 — Legacy carousel preservation:** Requests omitting `mediaFormat` default to `CAROUSEL`.
  - **INV-7 — Future tenant readiness:** Extended `jobs` rows persist `tenant_id`.
- From [initiative-carousel-studio-mvp.md](../../../initiative-carousel-studio-mvp/initiative-carousel-studio-mvp.md#invariants): `MVP INV-1` (backwards compatibility), `MVP INV-2` (chrome-free exports), `MVP INV-5` (graceful backend degradation).

**No parent `arch-spine` exists.** Inline baseline paradigm: modular monolith Spring Boot `4.1.0` (`insta-api`, JDK `21`, port `8081`) backed by PostgreSQL (`H2` in tests), lightweight React `18` SSR sidecar (`renderer`, port `3001`), React `19` + Vite `8` (`carousel-maker-ui`), and a new decoupled Node/Playwright/FFmpeg sidecar (`video-renderer`, port `3002`). Sibling `E02` owns `AD-1`–`AD-7` in [arch-epic-multi-account-publishing.md](../../epic-multi-account-publishing/arch-epic-multi-account-publishing/arch-epic-multi-account-publishing.md); `E04` allocates local decisions starting at **`AD-8`**.

**Resolved epic open questions (2026-12-27):**
- **OQ-2 (Engine):** Decoupled Playwright/Chromium + FFmpeg worker (`video-renderer`) reusing `renderer` (`:3001`) `9:16` SSR HTML frames.
- **OQ-4 (Audio):** Bundled royalty-free local music beds with fade-in/out + silent stereo AAC fallback (`anullsrc`).
- **OQ-5 (Storage/limits):** Cloudinary Free tier confirmed (`100 MB` video upload cap); output capped at `<= 50 MB` and `3s–60s` (`15–30s` default).

**Gating dependencies:**
- `E02` (built, in review): `instagram_accounts`, `InstagramCredentialResolver`, `SecretRedactor`, Flyway `V1`/`V2`, `jobs.media_format`.
- `E03` (refined, backlog — stories `3.1`–`3.3`): Flyway `V3` (`jobs.source_job_id`, `jobs.aspect_ratio`), `9:16` SSR frames (`1080×1920`, `>= 250px` safe zone), format-aware `InstagramPublisherService.publish(Job)`, and `POST /api/v1/carousels/{jobId}/repurpose`.

## Codebase grounding

Verified live files in the repo (and planned `E03` seams marked):

| Module | Current State (Verified) | E04 Touch Point / Constraint |
| --- | --- | --- |
| [insta-api/build.gradle](../../../../insta-api/build.gradle) | Spring Boot `4.1.0`, Spring AI `1.1.0-SNAPSHOT` (`gemini-3.5-flash`), Playwright `1.44.0`, Flyway, Cloudinary `1.38.0`, Resilience4j | Keep video binaries and FFmpeg out of JVM; call `video-renderer` over HTTP via `RestClient` |
| [insta-api/Dockerfile](../../../../insta-api/Dockerfile) | `mcr.microsoft.com/playwright/java:v1.44.0-jammy`, non-root `pwuser` | Unchanged; video rendering stays out of `insta-api` |
| [renderer/package.json](../../../../renderer/package.json) & [renderer/Dockerfile](../../../../renderer/Dockerfile) | `node:22-alpine`, React `18.2.0`, Tailwind `3`, Prism, QRCode; zero video deps | Stays lightweight HTML/SVG SSR; **do not** add FFmpeg/Remotion here; `E04` calls `POST /render` for `9:16` frame HTML |
| [docker-compose.yml](../../../../docker-compose.yml) | `auth-service`, `carousel-maker-ui`, `insta-api`, `resume-api`, `gotenberg`, `postgres` (`renderer` commented out) | Add `video-renderer` service (`3002:3002`, `mem_limit: 2g`, `/health` check) |
| [Job.java](../../../../insta-api/src/main/java/com/instaworkflow/api/entity/Job.java) & [V2__multi_account_publishing.sql](../../../../insta-api/src/main/resources/db/migration/V2__multi_account_publishing.sql) | Has `tenant_id`, `brand_kit_id`, `instagram_account_id`, `media_format` (default `'CAROUSEL'`), `image_urls`, `pdf_url`, `instagram_container_id`, `instagram_media_id` | `E03` `V3` adds `source_job_id` + `aspect_ratio`; `E04` `V4` adds `video_url`, `cover_url`, `duration_seconds`, `video_size_bytes`, `audio_track_id`, `reel_spec_json` |
| [MediaFormat.java](../../../../insta-api/src/main/java/com/instaworkflow/api/dto/MediaFormat.java) | Enum already defines `REEL`, currently rejected by `parseOrDefaultForE02` | Open `REEL` (`aspectRatio` locked to `9:16`) |
| [StorageService.java](../../../../insta-api/src/main/java/com/instaworkflow/api/service/storage/StorageService.java), [CloudinaryStorageService.java](../../../../insta-api/src/main/java/com/instaworkflow/api/service/storage/CloudinaryStorageService.java), [LocalStorageService.java](../../../../insta-api/src/main/java/com/instaworkflow/api/service/storage/LocalStorageService.java) | Only `saveImage(byte[], String)` and `savePdf(byte[], String)` (`resource_type: "raw"`) | Add `saveVideo(Path, String)` streaming file upload (`resource_type: "video"`, avoiding 50 MB `byte[]` on JVM heap) + `deleteVideo(String)` |
| [GenerationRequest.java](../../../../insta-api/src/main/java/com/instaworkflow/api/dto/GenerationRequest.java), [GenerationController.java](../../../../insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java), [GenerationService.java](../../../../insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java) | Supports `deckFormat`, `slideCount`, `brandKitId`, `instagramAccountId`, `mediaFormat`; `E03` adds `aspectRatio` and `POST /carousels/{jobId}/repurpose` | Accept optional `audioTrackId` and `targetDurationSeconds`; support `REEL` on generate, upload (MP4), and `/repurpose`; add `GET /api/v1/reels/audio-tracks` |
| [InstagramPublisherService.java](../../../../insta-api/src/main/java/com/instaworkflow/api/service/InstagramPublisherService.java) | Currently `publishCarousel(Job)` only; `E03` introduces format dispatch | Add `REEL` dispatch (`media_type=REELS`, `video_url`, `cover_url`/`thumb_offset`, `caption`, `share_to_feed=true`) and dedicated video polling profile |
| [PublisherScheduler.java](../../../../insta-api/src/main/java/com/instaworkflow/api/service/PublisherScheduler.java) | 60s fixed delay, catches `AccountCredentialException` before conflict branch, uses `SecretRedactor` | Reuse unchanged for `REEL` jobs (calls `publish(job)`) |
| [carousel-maker-ui/package.json](../../../../carousel-maker-ui/package.json) | React `19.2.7`, Vite `8.1.0`, `oxlint` | Zero new video deps needed — native HTML5 `<video controls preload="metadata">` covers Studio preview & scrubbing |
| [automation_spec.md](../../../../docs/specs/automation_spec.md) | Synced to `E01` + `E02` (`SINGLE_IMAGE`, `STORY`, `REEL` rejected with `400`) | Update §3A–3C at `E04` close |

## Story seam contracts

Canonical machine-readable contract emitted beside this document at [contract.yaml](./contract.yaml).

### 1. `video-renderer` sidecar HTTP API (internal port `3002`, `VIDEO_RENDERER_URL`)

Optional shared header `X-Renderer-Token` (`VIDEO_RENDERER_TOKEN`, ignored when unset for local dev; required when configured).

| Method & Path | Request | Response (`200`/`204`) | Error Contract |
| --- | --- | --- | --- |
| `GET /health` | — | `{ status, service: "video-renderer", ffmpegVersion, ffprobeVersion, busy, maxDurationSeconds, maxOutputBytes }` | `503` if `ffmpeg`/`ffprobe` unavailable |
| `GET /audio-tracks` | — | `AudioTrack[]` (`id`, `label`, `mood`, `durationSeconds`, `license`) | — |
| `POST /render-reel` | `{ html, slideIds, outroHtml?, sceneDurationsSeconds[], transition, audioTrackId?, fps?, maxBytes? }` | `{ renderId, artifactUrl, coverUrl?, probe: VideoProbe, renderDurationMs, audioTrackUsed }` | `400` invalid scenes/duration/size; `401` bad token; `429` busy (concurrency `= 1`); `500` render/encode error |
| `GET /artifacts/{renderId}` | — | Binary `video/mp4` stream (or `GET /artifacts/{renderId}/cover` `image/jpeg`) | `404` unknown/expired |
| `DELETE /artifacts/{renderId}` | — | `204 No Content` (removes `/tmp/video-renderer/{renderId}`) | `404` ignored idempotently |
| `POST /probe` | Multipart MP4 (`file`) or `{ url }` (HTTPS only) | `VideoProbe` (`width`, `height`, `durationSeconds`, `videoCodec`, `audioCodec`, `pixFmt`, `frameRate`, `fileSizeBytes`, `hasFastStart`) | `400` invalid/unreadable media or non-HTTPS URL |

**`VideoProbe` compliance rules:** `width == 1080`, `height == 1920`, `videoCodec == "h264"`, `audioCodec == "aac"`, `pixFmt == "yuv420p"`, `23 <= frameRate <= 60`, `3 <= durationSeconds <= 60`, `fileSizeBytes <= 52_428_800` (`50 MB`), `hasFastStart == true` (`moov` before `mdat`).

### 2. Additive `insta-api` endpoints and DTO fields

- **`GET /api/v1/reels/audio-tracks`** (`@CrossOrigin(origins = "*")`): Proxies `video-renderer`'s track manifest (returns `503` with `{"error": "..."}` if `video-renderer` is unreachable, keeping Studio non-blocking per `MVP INV-5`).
- **`POST /api/v1/carousels`:** Accepts `mediaFormat: "REEL"` with `aspectRatio` defaulted/locked to `"9:16"` (`400` on other aspect ratios), optional `audioTrackId` (`"none"` or manifest ID), and optional `targetDurationSeconds` (`3–60`, default `20`). Runs async (`202 Accepted`) unless `?sync=true` explicitly requested for tests.
- **`POST /api/v1/carousels/upload`:** When `mediaFormat=REEL`, accepts `1` MP4 file (`video/mp4`, size `<= 50 MB` via `MAX_VIDEO_UPLOAD_SIZE=50MB`, `MAX_UPLOAD_REQUEST_SIZE=60MB`, verified via `video-renderer` `POST /probe` before uploading to storage — rejects non-compliant codecs/dimensions/duration with `400` before creating orphaned storage assets). Image uploads keep the `MAX_UPLOAD_FILE_SIZE=15MB` check. Optionally accepts `cover` image part (`image/jpeg`/`image/png`).
- **`POST /api/v1/carousels/{jobId}/repurpose` (extends `E03` contract):** Accepts `targetFormat: "REEL"` with optional `audioTrackId`, `targetDurationSeconds`, `includeOutro` (default `true`), `brandKitId`, `instagramAccountId`, `scheduledAt`. Requires source `Job` to carry valid `carouselJson`; builds storyboard deterministically (**zero LLM call**), persists `Job` (`PENDING`, `sourceJobId = jobId`, `tenantId = source.tenantId`), dispatches Reel rendering asynchronously, and returns **`202 Accepted`** (`201 Created` stays for synchronous `SINGLE_IMAGE`/`STORY`).
- **`CarouselResponse` (additive nullable fields, preserving `MVP INV-1`):**
  - `videoUrl` (`string | null`)
  - `coverUrl` (`string | null`)
  - `durationSeconds` (`number | null`)
  - `videoSizeBytes` (`number | null`)
  - `audioTrackId` (`string | null`)
  - `reelSpecJson` (`string | null` — serialized storyboard + `VideoProbe` snapshot)

### 3. Internal Java seams

- `StorageService.saveVideo(Path localFile, String fileName) -> String` (default throws `UnsupportedOperationException`; `CloudinaryStorageService` uploads `resource_type: "video"`, `LocalStorageService` writes to `./output/<fileName>.mp4`).
- `StorageService.deleteVideo(String fileName) -> void` (best-effort cleanup; Cloudinary `destroy` with `resource_type: "video"`).
- `VideoRendererClient`: `RestClient` wrapper for `video-renderer` (`connectTimeout=5s`, `readTimeout=120s`, streams `GET /artifacts/{renderId}` directly to a `Files.createTempFile` path, always invokes `DELETE /artifacts/{renderId}` in `finally`, deletes temp file after upload).
- `ReelRenderingService`: Requests `9:16` HTML from `renderer` (`:3001`) + optional Brand Kit outro HTML, calls `VideoRendererClient.renderReel`, verifies `VideoProbe` invariants (`fileSizeBytes <= 52_428_800`, `width=1080`, `height=1920`, `h264`/`aac`, `3–60s`), uploads MP4 + cover JPEG, and cleans up on error.
- `ReelStoryboardService`: Generates `ReelStoryboard` via Spring AI `ChatModel` for fresh prompts OR converts existing `CarouselData` (`slides[]` or `slide1`–`slide5`) deterministically for repurposed decks.

## Data schema and migrations

```mermaid
erDiagram
    JOBS ||--o{ JOBS : "repurposed via source_job_id (V3)"
    INSTAGRAM_ACCOUNTS ||--o{ JOBS : "publishes to (V2)"
    BRAND_KITS ||--o{ JOBS : "styles (V2)"
    JOBS ||--o{ POST_INSIGHTS : "measured by (V1/V2)"
```

### Flyway migration `V4__reels_video_pipeline.sql` (additive on `E03` `V3`)

Uses standard SQL types compatible with both PostgreSQL 16 and H2 `MODE=PostgreSQL` (avoiding `TIMESTAMPTZ` / `JSONB`):

```sql
-- V4 additive migration for E04 Reels video pipeline.
-- Builds on E03 V3 (jobs.source_job_id, jobs.aspect_ratio).

ALTER TABLE jobs
    ADD COLUMN IF NOT EXISTS video_url TEXT;

ALTER TABLE jobs
    ADD COLUMN IF NOT EXISTS cover_url TEXT;

ALTER TABLE jobs
    ADD COLUMN IF NOT EXISTS duration_seconds DOUBLE PRECISION;

ALTER TABLE jobs
    ADD COLUMN IF NOT EXISTS video_size_bytes BIGINT;

ALTER TABLE jobs
    ADD COLUMN IF NOT EXISTS audio_track_id VARCHAR(64);

ALTER TABLE jobs
    ADD COLUMN IF NOT EXISTS reel_spec_json TEXT;
```

- **Rollback safety:** Every `V4` column is nullable; `CAROUSEL`, `SINGLE_IMAGE`, and `STORY` rows stay untouched (`INV-6`). Pre-E04 binaries ignore new columns cleanly.
- **Tenant readiness (`INV-7`):** Every created or repurposed `REEL` row persists `tenant_id` (`source.tenantId` on repurpose, `DEFAULT_TENANT_ID = 1L` on fresh create/upload).
- **Retention:** `video-renderer` deletes temp artifacts immediately after `insta-api` download (plus startup sweep and `30 min` TTL sweep in `/tmp/video-renderer`).

## Component and state flows

```mermaid
sequenceDiagram
    participant UI as carousel-maker-ui
    participant API as insta-api
    participant LLM as Gemini / ChatModel
    participant SSR as renderer (:3001)
    participant VID as video-renderer (:3002)
    participant CDN as Cloudinary / Local
    participant IG as Meta Graph API

    UI->>API: POST /carousels (mediaFormat=REEL) OR /carousels/{id}/repurpose
    API->>API: Validate routing, format=REEL, aspect=9:16, audioTrackId
    API-->>UI: 202 Accepted (PENDING, tenant_id, instagram_account_id)
    alt Fresh prompt
        API->>LLM: Generate ReelStoryboard (3-8 scenes, clamped 3-60s)
    else Repurposed carousel
        API->>API: Build ReelStoryboard deterministically from carouselJson
    end
    API->>SSR: POST /render (format=story, aspectRatio=9:16, safe zone >=250px)
    SSR-->>API: 9:16 HTML + slideIds[]
    API->>VID: POST /render-reel (html, slideIds, outroHtml, durations, audioTrackId)
    VID->>VID: Playwright capture 1080x1920 PNGs (chrome-free)
    VID->>VID: FFmpeg zoompan/xfade + progress bar + audio (or anullsrc) -> H.264/AAC MP4
    VID->>VID: ffprobe validate + extract JPEG cover (frame @ 0.5s)
    VID-->>API: { renderId, probe, artifactUrl, coverUrl }
    API->>VID: GET /artifacts/{renderId} (stream to temp file)
    API->>CDN: saveVideo(tempFile) [resource_type=video] + saveImage(cover)
    API->>VID: DELETE /artifacts/{renderId} (finally)
    API->>API: Save Job COMPLETED (videoUrl, coverUrl, probe fields)

    Note over API,IG: Approve -> PublisherScheduler -> InstagramPublisherService
    API->>API: Resolve creds (INV-4) + validate HTTPS, <=50MB, 9:16, H.264/AAC, 3-60s
    alt INSTAGRAM_DRY_RUN=true (INV-5)
        API-->>API: Log validated REELS payload; skip media_publish (stay APPROVED)
    else live mode
        API->>IG: POST /{ig-user-id}/media (media_type=REELS, video_url, caption, cover_url, share_to_feed=true)
        IG-->>API: containerId (persisted immediately)
        API->>IG: Poll status_code (max 30 x 5s = 150s) until FINISHED
        API->>IG: POST /{ig-user-id}/media_publish (creation_id=containerId)
        IG-->>API: instagramMediaId -> PUBLISHED
    end
```

### FFmpeg encoding recipe (reference contract for `video-renderer`)

- **Per-scene video:** Static `1080×1920` PNG frame → subtle crop/scale pan (`<= 1.08×` zoom so code blocks stay legible) at `30 fps` for `sceneDuration` seconds.
- **Transitions:** `xfade` (`fade` / `slideleft`, `0.35s`) between consecutive scenes + optional bottom progress bar (`drawbox` animating width across total duration) + Brand Kit outro card (`2.5s` default).
- **Audio:** If `audioTrackId` resolves to a local bundled track, loop/trim to total duration with `-af afade=t=in:st=0:d=0.4,afade=t=out:st=<total-1.0>:d=1.0`; otherwise synthesize silent stereo AAC via `anullsrc=r=48000:cl=stereo`.
- **Output encode:** `-c:v libx264 -profile:v main -level:v 4.0 -pix_fmt yuv420p -r 30 -g 60 -keyint_min 60 -crf 22 -maxrate 8M -bufsize 16M -c:a aac -b:a 128k -ar 48000 -ac 2 -movflags +faststart`.
- **Size retry:** If `fileSizeBytes > 52_428_800` (`50 MB`), re-encode once with `-crf 27 -maxrate 5M -bufsize 10M`; if still `> 50 MB`, return `400` with explicit size error (zero Cloudinary upload).

### Failure & retry paths

| Failure Point | Behavior | Job State |
| --- | --- | --- |
| `video-renderer` unreachable / `429` busy | Retry once after `10s` on `429` busy; otherwise fail render with explicit message naming `video-renderer` | `FAILED` |
| `ffprobe` fails Meta/Cloudinary spec | `video-renderer` deletes temp dir and returns `400`/`500` naming the failing probe field | `FAILED` |
| Cloudinary upload fails after cover succeeded | `insta-api` calls best-effort `deleteImage(coverName)` and removes temp file | `FAILED` |
| Linked account token missing/expired/disconnected | `AccountCredentialException` caught by `PublisherScheduler` before conflict handler (`INV-4`, even in `dryRun=true`) | `PUBLISH_FAILED` (redacted) |
| Meta `REELS` container `status_code=ERROR`/`EXPIRED` or poll timeout (`150s`) | Keeps persisted `instagramContainerId`; manual retry or `resetContainer=true` | `PUBLISH_FAILED` (redacted) |

### `OKR-4` telemetry & verification hooks

| Measure | Signal | Where Recorded |
| --- | --- | --- |
| Spec compliance (`Passable`) | `VideoProbe` (`1080×1920`, `h264`, `aac`, `yuv420p`, `3–60s`, `<= 50 MB`, `hasFastStart`) | Persisted inside `jobs.reel_spec_json` and logged at `COMPLETED` |
| Render latency (`Excellent`: p95 `< 90s`) | `renderDurationMs` returned by `video-renderer` | Logged by `ReelRenderingService` (`INFO`) and stored inside `jobs.reel_spec_json` |
| Dry-run validation (`INV-5`) | Validated account, format, URL, duration, codec, size summary | Logged by `InstagramPublisherService` (`[DRY RUN]`) with `0` `media_publish` calls |
| Publish reliability (`Good`: `<= 10%` terminal `PUBLISH_FAILED` / 10 runs) | Count of `REEL` `jobs` by terminal status (`PUBLISHED` vs. `PUBLISH_FAILED`) | Queryable directly from `jobs` where `media_format = 'REEL'` |

## AI and probabilistic boundaries

- **Split:**
  - **Fresh-prompt `REEL`:** Probabilistic step is confined to `ReelStoryboardService` calling Spring AI `ChatModel` (configured via `spring.ai.google.genai.chat.options.model=gemini-3.5-flash`, no hardcoded snapshot inside prompts) via `BeanOutputConverter<ReelStoryboardPayload>` using a new prompt template `prompts/reel-storyboard-prompt.st`.
  - **Repurposed `REEL` (from carousel `Job`):** **100% deterministic** — maps existing `carouselJson` (`slides[]` or `slide1`–`slide5`) directly into `ReelStoryboard` scenes + Brand Kit outro with **zero LLM calls**.
  - **Rendering, FFmpeg encoding, probing, audio mixing, and Meta publishing:** **100% deterministic.**
- **Validation & clamping:** Reject empty/invalid payloads; cap scenes to `3–8` (plus optional outro); clamp each scene duration to `2.0s–8.0s` and total duration to `3.0s–60.0s`; strip markdown code fences from any snippet in `ReelStoryboard` (extracting or reusing `CodeValidationService`'s fence-stripping helper); enforce `<= 100` chars per headline so `9:16` safe zones do not overflow.
- **No tool calling / RAG:** The LLM receives only `{ topic, pillar, tone, targetDurationSeconds, format }` and has zero side-effecting tools.
- **Fallback:** On malformed LLM JSON, fail the job cleanly with redacted `errorMessage` and preserve client drafts (`MVP INV-5`).

## Invariants and decisions

Allocating local IDs starting at **`AD-8`** (continuing above `E02`'s `AD-1`–`AD-7` in [arch-epic-multi-account-publishing.md](../../epic-multi-account-publishing/arch-epic-multi-account-publishing/arch-epic-multi-account-publishing.md)).

### AD-8 — Decoupled `video-renderer` sidecar (`Playwright` + `FFmpeg`) `[ADOPTED]`
- **Binds:** `OKR-4` (Passable/Excellent `< 90s`), `MVP INV-2`, `INV-6`
- **Prevents:** Bloating `renderer` (`:3001` `node:22-alpine`) or `insta-api` (JVM) with Chromium+FFmpeg video dependencies and OOM failures.
- **Rule:** `insta-api` shall delegate MP4 rendering and `ffprobe` validation to the standalone `video-renderer` HTTP service (`:3002`, concurrency `= 1`), reusing `renderer` (`:3001`) `9:16` SSR HTML for slide frames and encoding strictly to H.264/AAC MP4 (`-movflags +faststart`).
- **Why:** Reuses existing slide templates with zero duplicate React tree and keeps the HTTP worker contract engine-agnostic if Remotion is ever introduced later (`OQ-2`).

### AD-9 — Bundled royalty-free audio beds with silent AAC fallback `[ADOPTED]`
- **Binds:** `OKR-4` (Good), Meta `REELS` AAC requirement
- **Prevents:** Missing audio tracks on Reels, Meta container rejections from video-only MP4s, external music API failures, and copyright risk.
- **Rule:** `video-renderer` shall serve bundled royalty-free tracks from `assets/audio/` via `GET /audio-tracks`, apply fade-in/out to the selected track, and synthesize a `48 kHz` stereo silent AAC track (`anullsrc`) when `audioTrackId` is `"none"` or absent.
- **Why:** Deterministic, zero recurring API cost, and always Meta-compliant (`OQ-4`).

### AD-10 — Cloudinary Free `100 MB` & Meta `300 MB` hard caps `[ADOPTED]`
- **Binds:** `OKR-4`, `INV-5`
- **Prevents:** Rejected Cloudinary Free uploads (`> 100 MB`) and Meta container processing failures.
- **Rule:** `video-renderer` and `insta-api` shall enforce `3.0s <= durationSeconds <= 60.0s` (`15–30s` default target) and `fileSizeBytes <= 52_428_800` (`50 MB`); `video-renderer` shall re-encode once at `-crf 27 -maxrate 5M` before failing if the first pass exceeds `50 MB`.
- **Why:** Leaves `2×` headroom under Cloudinary Free's `100 MB` cap (`OQ-5`) and `6×` headroom under Meta's `300 MB` API limit.

### AD-11 — Pre-flight `REELS` validation, dedicated polling profile & `dryRun` safety `[ADOPTED]`
- **Binds:** `INV-4`, `INV-5`, `OKR-4` (Good `<= 10%` `PUBLISH_FAILED`)
- **Prevents:** Premature timeouts on Meta's async video transcoding, cross-account publish bleed, and accidental live publishes during dry-run.
- **Rule:** `InstagramPublisherService` shall validate `videoUrl` HTTPS, `coverUrl` HTTPS (when set), `width=1080`, `height=1920`, `h264`/`aac` probe metadata, `3–60s` duration, and `<= 50 MB` before calling Meta; resolve credentials solely via `InstagramCredentialResolver`; skip `media_publish` while `INSTAGRAM_DRY_RUN=true`; and poll live `REELS` containers with `reel-poll-max-attempts=30` and `reel-poll-interval-ms=5000` (`150s` ceiling).
- **Why:** Video container processing takes longer than static images; failing fast pre-flight keeps retry failure rates below `10%`.

### AD-12 — Additive Flyway `V4` video columns on `jobs` `[ADOPTED]`
- **Binds:** `INV-6`, `INV-7`
- **Prevents:** Breaking existing `CAROUSEL`/`SINGLE_IMAGE`/`STORY` jobs or diverging H2 vs. PostgreSQL schemas.
- **Rule:** `insta-api` shall add nullable `video_url`, `cover_url`, `duration_seconds`, `video_size_bytes`, `audio_track_id`, and `reel_spec_json` columns in `V4__reels_video_pipeline.sql` using H2 `MODE=PostgreSQL`-safe types, leaving `E03`'s `V3` (`source_job_id`, `aspect_ratio`) unchanged and persisting `tenant_id` on every `REEL` row.
- **Why:** Purely additive rollback safety matching `V2`/`V3` precedent.

### AD-13 — Deterministic carousel-to-Reel repurposing `[ADOPTED]`
- **Binds:** `OKR-4` (Passable), `MVP INV-2`, `INV-7`
- **Prevents:** Unnecessary LLM cost, latency, and slide hallucination when animating an existing carousel deck.
- **Rule:** `ReelStoryboardService` shall invoke the LLM only for fresh-prompt `REEL` generation and shall build `REEL` storyboards deterministically from `sourceJob.carouselJson` (plus optional Brand Kit outro card) when called via `POST /api/v1/carousels/{jobId}/repurpose`.
- **Why:** Faster, cheaper, and guarantees the Reel matches the approved carousel deck verbatim.

### AD-14 — Streamed temp-file video transfer (no Base64 / JVM heap bloat) `[ADOPTED]`
- **Binds:** `OKR-4` (Excellent `< 90s`), `OQ-5`
- **Prevents:** Out-of-memory crashes from Base64-encoding or buffering `50 MB` MP4s as `byte[]` inside `insta-api`.
- **Rule:** `video-renderer` shall serve rendered MP4s via binary `GET /artifacts/{renderId}` and delete them upon `DELETE /artifacts/{renderId}` (plus `30 min` TTL sweep); `insta-api` shall stream to a temp file, pass `Path` to `StorageService.saveVideo(Path, String)` (`LocalStorageService` writes `./output/<fileName>.mp4`, `CloudinaryStorageService` uploads `resource_type: "video"`), and remove both temp file and sidecar artifact in `finally`.
- **Why:** Keeps peak heap usage flat on small Docker hosts and avoids Base64 transfer overhead (`+33%`).

### AD-15 — Internal sidecar auth & temp cleanup hygiene `[ADOPTED]`
- **Binds:** `INV-2`, `MVP INV-5`
- **Prevents:** Unauthenticated access if `video-renderer` is ever exposed beyond the Docker network and unbounded `/tmp` disk growth.
- **Rule:** `video-renderer` shall enforce `X-Renderer-Token` whenever `VIDEO_RENDERER_TOKEN` is non-empty, accept only HTTPS URLs in `POST /probe`, and sweep `/tmp/video-renderer/*` older than `30 min` on startup and on a periodic timer.
- **Why:** Simple defense-in-depth with zero external infrastructure.

## Stack

Verified pinned/external requirements:

| Name | Version / Spec | Purpose |
| --- | --- | --- |
| Node.js (`video-renderer` base) | `node:22-bookworm-slim` or `mcr.microsoft.com/playwright:v1.49+` (exact digest pinned at build) | Headless Chromium + Node HTTP worker |
| `ffmpeg` & `ffprobe` | Debian Bookworm / Jammy distro package (`>= 5.1`, supports `xfade`, `zoompan`, `libx264`, `aac`) | Video assembly, encoding (`-movflags +faststart`), spec probing |
| `cloudinary-http45` | `1.38.0` (existing in `insta-api/build.gradle`) | Supports `resource_type: "video"` upload via `File`/`Path` |
| HTML5 `<video controls preload="metadata">` | Browser native (`carousel-maker-ui`) | Studio preview & scrubbing (`OKR-4` Excellent), zero extra JS deps |

**Verified external limits:**
- Meta Graph API `REELS`: MP4/MOV, H.264/HEVC, `yuv420p`, progressive, closed GOP, 23–60 fps, VBR `<= 25 Mbps`, AAC `<= 48 kHz`, mono/stereo, `moov` at front (`+faststart`), `3s–15m`, `<= 300 MB`, recommended `1080×1920`.
- Cloudinary Free plan (`resource_type: "video"`): `100 MB` max file size (standard and chunked).

## Spine impact and deferred

- **No parent `arch-spine` exists.** No parent `AD-n` conflicts.
- **Integration doc required at build time (per root `AGENTS.md`):** Add `docs/reels-video-setup.md` documenting `video-renderer`, `VIDEO_RENDERER_URL`, `VIDEO_RENDERER_TOKEN`, `MAX_VIDEO_UPLOAD_SIZE`, bundled audio tracks, Cloudinary Free `100 MB` limit, and env entries in `.env.example`.
- **Spec update at `E04` close:** Update `docs/specs/automation_spec.md` §3A, §3B, §3C, and §5 (`video-renderer` + `V4` + `REELS` publish flow).
- **Deferred to `bmad-agent-dev`:** Exact Playwright image tag pin, exact `ReelStoryboardPayload` JSON field names, FFmpeg transition preset styling, `video-renderer` internal module layout, and `carousel-maker-ui` modal/control styling (following `DESIGN.md`).
- **Pre-requisite reminder:** Complete `E03` stories `3.1`–`3.3` before implementing `E04`, since `E04` consumes `V3` (`source_job_id`, `aspect_ratio`), `renderer`'s `9:16` safe-zone frame preset, and `POST /api/v1/carousels/{jobId}/repurpose`.

## Open questions

1. **Bundled audio tracks sourcing (Owner: User / Dev, revisit: before `E04 S1` build):** Select 3–5 license-clean royalty-free tracks (e.g., Pixabay / CC0 loops) with attribution in `video-renderer/assets/audio/README.md`. Until tracks are added, silent stereo AAC fallback (`anullsrc`) keeps rendering runnable.

## Assumptions

Accepted as defaults under finalization on 2026-12-27 (revisit when slicing or deploying `E04`):
- **Hosting target (`OQ-5`):** `video-renderer` runs in local Docker Compose (`3002:3002`, `mem_limit: 2g`, concurrency `= 1`) during `E04`; cloud worker deployment (Render/Fly/VPS) is deferred.
- **Async repurpose status (`Story seam contracts` §2):** `POST /api/v1/carousels/{jobId}/repurpose` returns `202 Accepted` for `targetFormat: "REEL"` (async render) while preserving `201 Created` for synchronous `SINGLE_IMAGE`/`STORY` (`E03`).
- **Upload limits (`Story seam contracts` §2):** Multipart MP4 upload uses `MAX_VIDEO_UPLOAD_SIZE=50MB` and `MAX_UPLOAD_REQUEST_SIZE=60MB`, while image uploads keep `MAX_UPLOAD_FILE_SIZE=15MB`.
- **Sidecar busy retry (`Component and state flows`):** `insta-api` retries once after `10s` on `429` busy from `video-renderer` before failing the job.
- **Brand Kit outro & `share_to_feed`:** Default outro card duration is `2.5s`; Meta `REELS` container sets `share_to_feed=true`.
