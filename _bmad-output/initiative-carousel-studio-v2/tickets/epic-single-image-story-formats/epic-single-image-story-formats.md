---
type: epic
title: "Single-Image & Story Export/Publish"
parent: initiative-carousel-studio-v2
covers: ["CAP-3"]
okrs: ["OKR-3"]
invariants: ["INV-4", "INV-5", "INV-6", "INV-7"]
sources:
  - _bmad-output/initiative-carousel-studio-v2/initiative-carousel-studio-v2.md
  - _bmad-output/initiative-carousel-studio-v2/prd-carousel-studio-v2.md
companions:
  - _bmad-output/initiative-carousel-studio-v2/prd-carousel-studio-v2.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-single-image-story-formats/ux-epic-single-image-story-formats/ux-epic-single-image-story-formats.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-single-image-story-formats/ux-epic-single-image-story-formats/EXPERIENCE.md
  - docs/specs/automation_spec.md
after: ["epic-multi-account-publishing"]
status: done
refined: true
risk: medium
---

# Single-Image & Story Export/Publish

## Description

Add `SINGLE_IMAGE` (`1:1`/`4:5`) and `STORY` (`9:16`, `1080×1920`) generation, repurposing from an existing carousel `Job` (`sourceJobId`), JPEG rendering/export complying with Meta Graph API constraints (`OQ-3`), Studio preview with toggleable Story safe-zone guides, and format-aware publishing routed through `E02`'s per-account publisher.

## Outcome

A solo operator generates fresh or repurposed single-image feed posts and `9:16` Stories inside Studio, previews them with Story safe zones, exports chrome-free JPEGs, queues 1-click Story + Feed single repurposing batches, and publishes them safely through the linked Instagram account.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-3 | Static format expansion | `0` (`CAROUSEL` only) | Single-image (`1:1` / `4:5`) and `9:16` Story formats both generated fresh and repurposed from an existing deck | Both formats publish end-to-end via Meta Graph API (dry-run verified; `>= 1` live post per format) | One-click "Repurpose deck → Story teaser + Feed single" batch queued from Studio | Unit/contract tests + live dry-run & Meta container check at `E03` close | `1`, `2`, `3` |

## Invariants

Inherited from [initiative-carousel-studio-mvp.md](../../../initiative-carousel-studio-mvp/initiative-carousel-studio-mvp.md#invariants): `MVP INV-1` (backwards compatibility), `MVP INV-2` (chrome-free exports), and `MVP INV-5` (graceful backend degradation preserving local drafts and Brand Kits).

- **INV-4 — Account-routed publishing:** Publishing and insight fetches execute solely with the referenced `BrandKit` / `InstagramAccount` credentials, recording `PUBLISH_FAILED` when unavailable without global fallback.
- **INV-5 — Dry-run safety across formats:** WHILE `INSTAGRAM_DRY_RUN=true`, validate media URLs, format dimensions, JPEG format/size, and container payloads without calling `media_publish` for `SINGLE_IMAGE` or `STORY`.
- **INV-6 — Legacy carousel preservation:** Requests omitting `mediaFormat` default to `CAROUSEL`, preserving existing PNG captures, `1:1`/`4:5` exports, and 5-slide JSON contracts.
- **INV-7 — Future tenant readiness:** Extended `jobs` rows persist `tenant_id` on every created and repurposed job.

## Requirements

- **E03-REQ-01 — Flyway `V3` schema for repurposing & aspect ratio (`INV-6`, `INV-7`):**
  - `insta-api` shall add Flyway migration `V3__single_image_and_story_formats.sql` adding `jobs.source_job_id UUID NULL REFERENCES jobs(id) ON DELETE SET NULL` (with index `idx_jobs_source_job_id`) and `jobs.aspect_ratio VARCHAR(8) NULL`.
  - `insta-api` shall map `sourceJobId` and `aspectRatio` on `Job` and validate cleanly under `ddl-auto=validate` on H2 `MODE=PostgreSQL` and PostgreSQL while preserving `tenant_id` persistence (`INV-7`).
- **E03-REQ-02 — `MediaFormat` & request contract expansion (`INV-6`, `INV-7`):**
  - `insta-api` shall accept `CAROUSEL`, `SINGLE_IMAGE`, and `STORY` for `mediaFormat` on `POST /api/v1/carousels` and `POST /api/v1/carousels/upload`, defaulting omitted/blank `mediaFormat` to `CAROUSEL` (`INV-6`).
  - IF a request supplies `REEL` or an unknown `mediaFormat`, THEN `insta-api` shall return `400 Bad Request` with `{"error": "..."}`.
  - `insta-api` shall validate optional `aspectRatio`: allow `1:1` or `4:5` for `SINGLE_IMAGE` (defaulting to `4:5`), require `9:16` for `STORY` (defaulting to `9:16`), and reject invalid format/aspect combinations with `400 Bad Request` `{"error": "..."}`.
  - `CarouselResponse` shall expose `sourceJobId` (`UUID | null`) and `aspectRatio` (`string | null`) additively.
- **E03-REQ-03 — Single-frame `renderer` presets & `9:16` safe zone (`OQ-3`, `INV-6`):**
  - `renderer` (`POST /render`) shall accept optional `format` values `'single'` and `'story'` and `aspectRatio` values `'1:1'`, `'4:5'`, and `'9:16'` (`1080×1080`, `1080×1350`, `1080×1920`).
  - WHEN rendering `format: 'story'` (`9:16`), `renderer` shall apply vertical safe-zone padding (`>= 250px` top and bottom) so critical text, handles, and CTAs avoid Instagram's native UI overlays.
  - WHEN rendering existing `carousel`, `pdf`, or `reel` requests without the new fields, `renderer` shall preserve current output unchanged (`INV-6`).
- **E03-REQ-04 — Single-frame Playwright JPEG capture & upload guard (`OQ-3`, `INV-6`):**
  - WHEN rendering `SINGLE_IMAGE` or `STORY`, `RenderingService` shall set the Playwright viewport to the job's `aspectRatio` dimensions and capture a single sRGB JPEG image directly from Playwright (stepping quality down from `90` if required to keep the payload `<= 8 MB`).
  - IF a `SINGLE_IMAGE` or `STORY` render exceeds `8 MB` even at minimum JPEG quality OR a `POST /api/v1/carousels/upload` request supplies `!= 1` file for `SINGLE_IMAGE`/`STORY`, THEN `insta-api` shall fail cleanly with an explicit error message (`400 Bad Request` for upload mismatch).
  - WHEN rendering `CAROUSEL`, `RenderingService` shall continue capturing PNG slides unchanged (`INV-6`).
- **E03-REQ-05 — Format-aware Meta Graph API publishing (`OQ-3`, `INV-6`):**
  - `InstagramPublisherService` shall dispatch publishing by `Job.mediaFormat`:
    - `CAROUSEL`: execute the existing item/parent carousel flow unchanged (`INV-6`).
    - `SINGLE_IMAGE`: call `POST /{ig-user-id}/media` with `image_url` and `caption` (without `is_carousel_item` or `media_type=CAROUSEL`), poll container readiness, persist `instagramContainerId`, and publish via `media_publish`.
    - `STORY`: call `POST /{ig-user-id}/media` with `media_type=STORIES` and `image_url` (**omitting `caption` and any interactive sticker parameters** per `OQ-3`), poll container readiness, persist `instagramContainerId`, and publish via `media_publish`.
- **E03-REQ-06 — Pre-flight & dry-run format validation (`OQ-3`, `INV-5`):**
  - For `SINGLE_IMAGE` and `STORY`, `InstagramPublisherService` shall validate exactly `1` public HTTPS image URL and JPEG compatibility (URL extension `.jpg`/`.jpeg` or `image/jpeg` when detectable, rejecting non-JPEG `.png`/`.webp` URLs).
  - WHILE `INSTAGRAM_DRY_RUN=true`, `InstagramPublisherService` shall log validated account, format, aspect ratio, URL, and payload summary without calling Meta's `media_publish` endpoint (`INV-5`).
- **E03-REQ-07 — Per-account credential routing & idempotency (`INV-4`, `INV-2`):**
  - `InstagramPublisherService` shall resolve credentials for `SINGLE_IMAGE` and `STORY` strictly through `InstagramCredentialResolver` (zero global fallback for linked jobs), short-circuiting already-published jobs (`instagramMediaId` present) in live mode and transitioning broken/missing credentials to `PUBLISH_FAILED` with redacted `errorMessage` (including under `dryRun=true`).
- **E03-REQ-08 — Carousel repurposing endpoint (`OKR-3`, `INV-7`):**
  - `insta-api` shall expose `POST /api/v1/carousels/{jobId}/repurpose` accepting `{ targetFormat, aspectRatio?, slideIndex?, instagramAccountId?, brandKitId?, scheduledAt? }` where `targetFormat` is `SINGLE_IMAGE` or `STORY` and `slideIndex` defaults to `1` (`1`-based).
  - On valid requests, `insta-api` shall create a new `Job` with `sourceJobId = jobId`, `tenantId = source.tenantId`, `mediaFormat = targetFormat`, validated `aspectRatio` (`4:5` default for `SINGLE_IMAGE`, `9:16` for `STORY`), and inherited or overridden validated `brandKitId`/`instagramAccountId`, and render the selected frame as a JPEG (`SINGLE_IMAGE` or `STORY`).
  - IF the source job is missing (`404`), lacks renderable carousel JSON/slides (`400`), `targetFormat` is not `SINGLE_IMAGE`/`STORY` (`400`), `slideIndex` is out of range (`400`), or `brandKitId`/`instagramAccountId` is invalid/mismatched (`400`), THEN `insta-api` shall reject the request with `{"error": "..."}` without mutating rows.
- **E03-REQ-09 — `9:16` aspect ratio, safe-zone overlay & chrome-free JPEG export (`MVP INV-1`, `MVP INV-2`, `OQ-3`):**
  - `carousel-maker-ui` shall extend `AspectRatio` to `'1:1' | '4:5' | '9:16'` (`1080×1920`).
  - Studio and `/#/auto` shall provide a toggleable `9:16` Story safe-zone guide overlay marking the top and bottom `250px` UI danger areas and exclude that overlay (and all editor chrome) from exported PNG/JPEG blobs (`MVP INV-2`).
  - `carousel-maker-ui` shall add single-frame JPEG export (`quality: 0.9`, warning/error when `> 8 MB`) alongside existing PNG, ZIP, and PDF exports (`MVP INV-1`).
- **E03-REQ-10 — `/#/auto` format selector & Story rules (`OQ-3`, `INV-6`):**
  - `/#/auto` shall provide a `Media Format` selector (`CAROUSEL`, `SINGLE_IMAGE`, `STORY`, defaulting to `CAROUSEL`).
  - WHEN `SINGLE_IMAGE` is selected, `/#/auto` shall allow `1:1` or `4:5` (default `4:5`); WHEN `STORY` is selected, `/#/auto` shall lock aspect ratio to `9:16`, display an inline notice that Instagram Stories via API do not support captions or interactive stickers, and omit `caption` from Story upload/publish metadata.
  - Legacy `CAROUSEL` requests shall omit `mediaFormat`/`aspectRatio` when unset (`INV-6`).
- **E03-REQ-11 — `/queue` format badges, lineage & 1-click batch repurpose (`OKR-3`, `MVP INV-5`):**
  - `/queue` cards, calendar views, and `QueueJobDrawer` shall display `CAROUSEL`, `SINGLE_IMAGE`, and `STORY` format badges and link `sourceJobId` when present.
  - On `COMPLETED`, `APPROVED`, or `PUBLISHED` `CAROUSEL` jobs, `QueueJobDrawer` shall expose **Repurpose → Single Image**, **Repurpose → Story (9:16)**, and a 1-click **Repurpose → Story + Feed Single** batch button calling `POST /api/v1/carousels/{jobId}/repurpose` with inline non-destructive status/error feedback (`MVP INV-5`).
- **E03-REQ-12 (`OKR-3`) — Spec sync & end-to-end verification:**
  - `docs/specs/automation_spec.md` §3A, §3B, and §3C shall be updated for `SINGLE_IMAGE`, `STORY`, Flyway `V3`, JPEG capture, and `/repurpose`.
  - Automated tests across `insta-api`, `renderer`, and `carousel-maker-ui` shall verify fresh and repurposed `SINGLE_IMAGE` (`1:1`/`4:5`) and `STORY` (`9:16`), dry-run Meta container payloads (`INV-5`), account-routed isolation (`INV-4`), chrome-free JPEG/safe-zone behavior (`MVP INV-2`), and zero `CAROUSEL` regressions (`INV-6`).

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **1** (`3.1`) | Flyway `V3` schema (`source_job_id`, `aspect_ratio`), `9:16` SSR frames & Playwright JPEG rendering | `E03-REQ-01`, `E03-REQ-02`, `E03-REQ-03`, `E03-REQ-04` | `INV-6`, `INV-7` | `OKR-3` |
| **2** (`3.2`) | Format-aware Meta Graph API publishing (`SINGLE_IMAGE`, `STORY`) & `/repurpose` API | `E03-REQ-05`, `E03-REQ-06`, `E03-REQ-07`, `E03-REQ-08` | `INV-2`, `INV-4`, `INV-5`, `INV-6`, `INV-7` | `OKR-3` |
| **3** (`3.3`) | Studio `9:16` preview, safe-zone overlay, JPEG export, `/#/auto` format picker, `/queue` repurpose & batch actions, spec close | `E03-REQ-09`, `E03-REQ-10`, `E03-REQ-11`, `E03-REQ-12` | `INV-4`, `INV-5`, `INV-6` (`MVP INV-1`, `INV-2`, `INV-5`) | `OKR-3` |

## Done when

- Both `SINGLE_IMAGE` (`1:1`/`4:5`) and `STORY` (`9:16`) render from a fresh prompt and from a repurposed carousel deck via `POST /api/v1/carousels/{jobId}/repurpose` (`OKR-3`).
- Both formats produce sRGB JPEG images `<= 8 MB` and pass dry-run Meta container validation (`media_type=STORIES` without `caption`/stickers; `SINGLE_IMAGE` with `caption`) plus live publish verification when credentials are configured (`INV-5`).
- Studio and `/#/auto` preview `9:16` with a toggleable safe-zone guide excluded from chrome-free exports (`MVP INV-2`), `/queue` offers 1-click Story + Feed Single batch repurposing (`OKR-3` Excellent), and legacy `CAROUSEL` requests stay unchanged (`INV-6`).
- `docs/specs/automation_spec.md` §3A/§3B/§3C is updated, and all affected checks pass (`insta-api` `.\gradlew.bat test`; `renderer` `npm test` + `npm run build:css`; `carousel-maker-ui` `node --test`, `tsc --noEmit`, `oxlint`, `vite build`).

## Boundaries

- Non-goal: Video Reels rendering and publishing (`E04`; keep `REEL` rejected with `400`).
- Non-goal: Interactive Instagram sticker API automation (link, poll, question, location, music — unsupported by Meta Graph API per `OQ-3`).
- Non-goal: Instagram Story `user_tags` (parked per Decision below).
- Touch point: `renderer` (`:3001`) — extends aspect presets to `9:16` (`1080×1920`) with `>= 250px` Story safe zones while preserving `1080×1080` and `1080×1350`.
- Touch point: `insta-api` `jobs` table — additive Flyway `V3` (`source_job_id` also consumed by `E04`).

## References

- parent — `_bmad-output/initiative-carousel-studio-v2/initiative-carousel-studio-v2.md`, section Capabilities (`CAP-3`)
- prd — `_bmad-output/initiative-carousel-studio-v2/prd-carousel-studio-v2.md`, sections OKRs (`OKR-3`), Journeys (`UJ-3`), Epic map (`E03`)
- spec — `docs/specs/automation_spec.md`, sections 3A, 3B, 3C
- design — `carousel-maker-ui/DESIGN.md`
- meta-docs — https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/content-publishing/ (Story `media_type=STORIES`, JPEG-only, `<= 8 MB`, no caption/stickers)

## Notes

- Decision: 2026-12-27 — **OQ-3 resolved:** Meta Graph API `media_type=STORIES` requires public HTTPS **sRGB JPEG** (`<= 8 MB`, PNG/WebP rejected), supports **no `caption`** parameter and **no interactive stickers** (link/poll/location/question/music). `9:16` (`1080×1920`) creative assets keep critical text/logos/CTAs outside the top and bottom `~250px` safe zones.
- Decision: 2026-12-27 — **JPEG capture strategy:** Capture sRGB JPEG directly from Playwright in `RenderingService` for `SINGLE_IMAGE` and `STORY` (stepping quality down from `90` if needed to stay `<= 8 MB`), so both local storage and Cloudinary receive Meta-ready JPEGs. Keep `CAROUSEL` PNG capture unchanged (`INV-6`).
- Decision: 2026-12-27 — **Scope for `OKR-3` Excellent:** Include the 1-click **"Repurpose deck → Story teaser + Feed single"** batch button in Story `3.3`.
- Decision: 2026-12-27 — **Slice into 3 sequential stories (`1 → 2 → 3`):** `1` = Flyway `V3` + `MediaFormat` + `9:16` SSR safe zones + Playwright JPEG capture; `2` = format-aware Meta publishing + `/repurpose` API; `3` = Studio `9:16` / safe-zone / JPEG export + `/#/auto` picker + `/queue` badges & batch repurpose + `automation_spec.md` close.
- Decision: 2026-12-27 — **Specialists update:** Winston (`arch-epic`) remains skipped. User subsequently ran Sally (`ux-epic-single-image-story-formats/`, `status: final`) settling Option A (`Safe Zone: ON` default for `9:16`/`STORY`), Option B (`RepurposeModal` mini-modal), and partial-batch inline retry.
- Parked: Instagram Story `user_tags` (coordinate-based user mentions) — out of scope for `E03` unless requested later.
- Closure: 2026-12-27 — Closed `done` by user confirmation (`accepted-with-open-items` per `epic-single-image-story-formats-retrospective.md`); stories `3.1`, `3.2`, and `3.3` marked `done`. Flyway `V1`–`V3` validated cleanly on local Docker PostgreSQL `16.16`. Remaining live checks noted open: live non-dry-run Meta `SINGLE_IMAGE`/`STORY` publish (`OKR-3` Good), live browser `html2canvas` `9:16` JPEG pixel export check, and live `/#/auto` + `/#/queue` static-format smoke check.
