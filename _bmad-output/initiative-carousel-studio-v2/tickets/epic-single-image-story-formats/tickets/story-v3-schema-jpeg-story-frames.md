---
id: 1
type: story
title: "Add V3 schema, 9:16 SSR safe-zone frames, and Playwright JPEG rendering"
parent: "epic-single-image-story-formats"
covers: ["E03-REQ-01", "E03-REQ-02", "E03-REQ-03", "E03-REQ-04"]
okrs: ["OKR-3"]
invariants: ["INV-6", "INV-7"]
context:
  - insta-api/src/main/resources/db/migration/V2__multi_account_publishing.sql
  - insta-api/src/main/java/com/instaworkflow/api/entity/Job.java
  - insta-api/src/main/java/com/instaworkflow/api/dto/MediaFormat.java
  - insta-api/src/main/java/com/instaworkflow/api/dto/GenerationRequest.java
  - insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java
  - insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/RenderingService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/storage/CloudinaryStorageService.java
  - renderer/src/renderer/renderTemplate.tsx
after: []
refined: true
hitl: false
risk: medium
---

# Add V3 schema, 9:16 SSR safe-zone frames, and Playwright JPEG rendering

## Description

Add the backend schema and rendering foundation for static non-carousel Instagram formats (`SINGLE_IMAGE` and `STORY`), leaving `CAROUSEL` PNG decks untouched:

- **Schema & API contract:** Additive Flyway `V3` migration adding `jobs.source_job_id` (also consumed by `E04`) and `jobs.aspect_ratio`, opening `MediaFormat` to `SINGLE_IMAGE` and `STORY` while continuing to reject `REEL` with `400`.
- **SSR & JPEG capture:** Extend `renderer` (`POST /render`) with `'single'`/`'story'` aspect presets (`1:1`, `4:5`, `9:16` with `>= 250px` Story safe zones) and capture single sRGB JPEGs (`<= 8 MB`) directly from Playwright for `SINGLE_IMAGE` and `STORY` per `OQ-3`.

## Requirements

- **E03-REQ-01 — Flyway `V3` schema (`INV-6`, `INV-7`):** `insta-api` shall execute `V3__single_image_and_story_formats.sql` adding `jobs.source_job_id UUID NULL REFERENCES jobs(id) ON DELETE SET NULL` (indexed via `idx_jobs_source_job_id`) and `jobs.aspect_ratio VARCHAR(8) NULL`.
- **E03-REQ-01 — Entity & validation (`INV-7`):** `insta-api` shall map `sourceJobId` and `aspectRatio` on `Job`, validate cleanly under `ddl-auto=validate` on H2 `MODE=PostgreSQL` and PostgreSQL, and retain `tenant_id` persistence.
- **E03-REQ-02 — Supported formats (`INV-6`):** `GenerationController` and `MediaFormat` shall accept `CAROUSEL`, `SINGLE_IMAGE`, and `STORY` on `POST /api/v1/carousels` and `POST /api/v1/carousels/upload`, defaulting omitted or blank `mediaFormat` to `CAROUSEL`.
- **E03-REQ-02 — Rejected formats:** IF a request supplies `REEL` or an unknown `mediaFormat`, THEN `insta-api` shall return `400 Bad Request` with `{"error": "..."}`.
- **E03-REQ-02 — Aspect ratio defaults & rejection:** `insta-api` shall accept `1:1` or `4:5` for `SINGLE_IMAGE` (defaulting to `4:5`) and `9:16` for `STORY` (defaulting to `9:16`). IF a request supplies an invalid format/aspect combination (e.g., `STORY` with `1:1` or `SINGLE_IMAGE` with `9:16`), THEN `insta-api` shall return `400 Bad Request` with `{"error": "..."}`.
- **E03-REQ-02 — Additive response fields:** `CarouselResponse` shall expose `sourceJobId` (`UUID | null`) and `aspectRatio` (`string | null`) on every job payload.
- **E03-REQ-03 — Single-frame SSR presets:** `renderer` (`POST /render`) shall accept optional `format` values `'single'` and `'story'` plus `aspectRatio` values `'1:1'`, `'4:5'`, and `'9:16'` (`1080×1080`, `1080×1350`, `1080×1920`), rendering a single frame.
- **E03-REQ-03 — Story safe-zone padding (`OQ-3`):** WHEN `renderer` renders `format: 'story'` (`9:16`), `renderer` shall apply `>= 250px` top and bottom safe-zone padding so critical text, handles, and CTAs avoid Instagram's native overlays.
- **E03-REQ-03 — Legacy SSR preservation (`INV-6`):** WHEN `renderer` receives `carousel`, `pdf`, or `reel` requests without the new fields, `renderer` shall preserve existing HTML/CSS output unchanged.
- **E03-REQ-04 — Playwright JPEG capture (`OQ-3`):** WHEN `RenderingService` renders `SINGLE_IMAGE` or `STORY`, `RenderingService` shall set the Playwright viewport to the job's `aspectRatio` dimensions and capture a single sRGB JPEG image (stepping JPEG quality down from `90` when needed to stay `<= 8 MB`).
- **E03-REQ-04 — Size & upload count failures:** IF a `SINGLE_IMAGE` or `STORY` JPEG still exceeds `8 MB` at minimum quality, THEN `RenderingService` shall throw an explicit failure error. IF `POST /api/v1/carousels/upload` supplies `!= 1` file for `SINGLE_IMAGE` or `STORY`, THEN `insta-api` shall return `400 Bad Request` with `{"error": "..."}`.
- **E03-REQ-04 — Legacy PNG preservation (`INV-6`):** WHEN `RenderingService` renders `CAROUSEL`, `RenderingService` shall continue capturing PNG slides unchanged.

## Invariants & Boundaries

- Binding invariants: `INV-6` (legacy carousel preservation), `INV-7` (future tenant readiness)
- Must not change: Existing `CAROUSEL` PNG capture, `1:1`/`4:5` deck rendering, `V1`/`V2` migrations, or `InstagramPublisherService` dispatch (handled in Story `2`).

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E03-REQ-01 | Fresh H2 `MODE=PostgreSQL` boot | Flyway `V1`–`V3` apply; `ddl-auto=validate` passes; `jobs.source_job_id` and `jobs.aspect_ratio` exist and default `null` | `insta-api` test suite |
| E03-REQ-02 | `SINGLE_IMAGE` (no aspect), `STORY` (no aspect), `STORY`+`1:1`, `REEL`, omitted `mediaFormat` | Defaults `4:5`, `9:16`; `400 {"error": ...}` for `STORY`+`1:1` and `REEL`; omitted defaults `CAROUSEL`; `CarouselResponse` includes `sourceJobId`/`aspectRatio` | `insta-api` controller/service tests |
| E03-REQ-03 | `POST /render` with `format: 'single'` (`1:1`, `4:5`) and `format: 'story'` (`9:16`) | Single frame HTML at exact viewport dimensions; Story CSS includes `>= 250px` top/bottom padding; legacy carousel render matches baseline | `renderer` `npm test` |
| E03-REQ-04 | Single-frame render (`SINGLE_IMAGE`, `STORY`) & upload with 2 files | Output is valid JPEG (`0xFF 0xD8`) `<= 8 MB` matching viewport dimensions; upload with 2 files returns `400`; `CAROUSEL` still captures PNG | `insta-api` rendering/upload tests |

Verify: Run `.\insta-api\gradlew.bat -p insta-api test` and `npm --prefix renderer test`; confirm all pass with exit `0`.

## References

- parent — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-single-image-story-formats/epic-single-image-story-formats.md`, section Requirements
- spec — `docs/specs/automation_spec.md`, section 3B
- meta-docs — https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/content-publishing/

## Notes

- Decision: 2026-12-27 — Capture sRGB JPEG directly from Playwright (stepping quality down from `90` to stay `<= 8 MB`) rather than uploading PNG and transforming URLs in Cloudinary, so both local storage and Cloudinary stay Meta-compliant (`OQ-3`).
- Risk note (`medium`): Use standard SQL types compatible with both H2 `MODE=PostgreSQL` and PostgreSQL 16 (avoid `TIMESTAMPTZ` / Postgres-only syntax, matching `V1`/`V2` precedent).
