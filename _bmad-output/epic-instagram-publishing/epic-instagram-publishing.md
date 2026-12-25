---
type: epic
title: "Instagram Publishing — Hardened Unattended Pipeline, Queue UI, and Direct Studio Upload"
covers: []
okrs: ["OKR-1", "OKR-2", "OKR-3"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-4", "INV-5"]
sources:
  - docs/specs/automation_spec.md
  - docs/specs/TODO.md
  - docs/cloudinary-setup.md
  - insta-api/src/main/java/com/instaworkflow/api/service/InstagramPublisherService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/PublisherScheduler.java
  - insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java
  - insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java
  - insta-api/src/main/resources/application.properties
  - docker-compose.yml
  - .env.example
  - carousel-maker-ui/src/AppRouter.tsx
  - carousel-maker-ui/src/services/instaApi.ts
  - carousel-maker-ui/src/utils/exportCarousel.ts
companions:
  - carousel-maker-ui/DESIGN.md
after: []
refined: true
risk: high
---

# Instagram Publishing — Hardened Unattended Pipeline, Queue UI, and Direct Studio Upload

## Description

Harden `insta-api`'s Instagram Graph API publisher with env-wired configuration, HTTPS pre-flight guards, child/parent container polling, idempotent retry, dry-run safety, and manual `publish-now`/`retry` controls; prove one real scheduled post going live unattended (`TODO.md` Phase 3); and add a `/queue` workspace plus direct PNG upload from `carousel-maker-ui` so creators can publish exact `1:1` or `4:5` Studio slides straight to Instagram.

## Outcome

Creators can schedule and publish 5-slide carousels end-to-end — both from autonomous `insta-api` jobs and directly from `carousel-maker-ui` — with safe dry-run verification, one-click retry/publish-now controls, and at least one verified unattended live Instagram post.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-1 | Unattended live scheduled posts completed end-to-end | `0` (`scheduling=false`, `use-cloudinary=false` hardcoded) | Dry-run scheduled flow completes end-to-end | `>= 1` scheduled carousel posts live to Instagram unattended with Cloudinary HTTPS URLs and persisted `instagramMediaId` | Live post verified + `docs/specs/TODO.md` Phase 3 checked off | Live Instagram post + `GET /api/v1/carousels/{jobId}` + `TODO.md` | S1, S2 |
| OKR-2 | Publish reliability, idempotency, and observability | Full-method `@Retry`, parent-only polling, swallowed errors, no manual retry | HTTPS guard, child+parent polling, and dry-run pass automated tests | Idempotent resume from `instagramContainerId`, `publish-now`/`retry` endpoints, and status fields exposed in API | Zero duplicate container creation on retry and clear token-expiry warning logs | `insta-api` JUnit tests (`./gradlew.bat test`) + dry-run check | S1, S2 |
| OKR-3 | Studio-to-Instagram publishing workflow | `carousel-maker-ui` only calls `GET /api/v1/carousels/json` | `/queue` lists jobs with approve/schedule/publish-now/retry | Direct upload of 5 Studio PNGs (`1:1` or `4:5`) + caption/hashtags creates a Cloudinary-backed job from `/` and `/auto` | Upload errors abort cleanly with inline messages and deep-link straight to `/#/queue` | Unit tests + `tsc` + `oxlint` + `vite build` + live UI smoke check | S3, S4 |

## Invariants

- **INV-1 — Dry-run safety:** WHEN `instagram.dry-run` is `true`, `InstagramPublisherService` shall never invoke Meta's `media_publish` endpoint.
- **INV-2 — Public HTTPS media only:** IF any job `imageUrls` entry is missing, blank, or does not start with `https://`, THEN `InstagramPublisherService` shall abort before calling Meta.
- **INV-3 — Credential hygiene:** Services, Compose configs, and docs shall load Meta and Cloudinary credentials strictly from environment variables (`.env`), never hardcoding or committing real secrets.
- **INV-4 — Non-goal boundaries:** `epic-instagram-publishing` shall not add `auth-service` JWT/RBAC resource-server wiring to `insta-api` and shall keep `renderer` disabled in `docker-compose.yml`.
- **INV-5 — Existing Studio & API contracts:** Existing `carousel-maker-ui` routes (`/` and `/auto`), `localStorage` keys, PNG/ZIP/PDF downloads, and `GET /api/v1/carousels/json` shall remain backwards-compatible.

## Requirements

- **REQ-01 — Env-var wiring:** `application.properties`, `docker-compose.yml`, and `.env.example` shall expose `SCHEDULING_ENABLED`, `USE_CLOUDINARY`, `INSTAGRAM_API_URL`, and `INSTAGRAM_DRY_RUN` with safe defaults (`false`, `false`, configurable Graph API base URL, `true`).
- **REQ-02 — HTTPS pre-flight guard:** IF any entry in `job.imageUrls` is null, blank, or does not begin with `https://`, THEN `InstagramPublisherService` shall fail the job with a descriptive error before creating any Instagram container.
- **REQ-03 — Child and parent container polling:** WHEN `InstagramPublisherService` creates carousel item containers and the parent carousel container, it shall poll `status_code` for each child and the parent until `FINISHED` or `PUBLISHED`.
- **REQ-17 — Container polling failure handling:** IF any child or parent container returns `ERROR` or `EXPIRED`, exceeds polling retries, or throws during polling, THEN `InstagramPublisherService` shall abort with a descriptive exception without calling `media_publish`.
- **REQ-04 — Idempotent container retry:** IF a retry occurs after `instagramContainerId` is persisted before polling and publishing, THEN `InstagramPublisherService` shall resume from the stored container ID instead of recreating duplicate containers.
- **REQ-05 — Dry-run mode:** WHEN `instagram.dry-run` is `true`, `InstagramPublisherService` shall validate URLs and build the full caption without calling `media_publish` or transitioning the job to `PUBLISHED`.
- **REQ-18 — Token-expiry warning:** WHEN Meta returns an OAuth or token-expiry error, `InstagramPublisherService` shall log an explicit actionable warning.
- **REQ-06 — Setup and spec documentation:** `docs/instagram-publishing-setup.md` shall document env vars, Graph API version guidance, Cloudinary requirements, dry-run validation, and live setup steps with zero real secrets (and `docs/specs/automation_spec.md` §3C shall be updated to match the hardened polling behavior).
- **REQ-07 — Publish-now endpoint:** WHEN a client calls `POST /api/v1/carousels/{jobId}/publish-now` on an `APPROVED` job, `GenerationController` shall immediately trigger publishing and update status/SSE events through `PUBLISHING -> PUBLISHED` or `PUBLISH_FAILED`.
- **REQ-19 — Publish-now state guard:** IF a client calls `POST /api/v1/carousels/{jobId}/publish-now` on a job whose status is not `APPROVED`, THEN `GenerationController` shall return HTTP `409 Conflict`.
- **REQ-08 — Retry endpoint:** WHEN a client calls `POST /api/v1/carousels/{jobId}/retry` on a `PUBLISH_FAILED` job, `GenerationController` shall transition the job back to `APPROVED`, clear `errorMessage`, and clear `instagramContainerId` when `?resetContainer=true`.
- **REQ-20 — Retry state guard:** IF a client calls `POST /api/v1/carousels/{jobId}/retry` on a job whose status is not `PUBLISH_FAILED`, THEN `GenerationController` shall return HTTP `409 Conflict`.
- **REQ-09 (OKR-1) — Unattended live post proof:** WHEN a scheduled `APPROVED` job reaches `scheduledAt` with `SCHEDULING_ENABLED=true`, `USE_CLOUDINARY=true`, and `INSTAGRAM_DRY_RUN=false`, `PublisherScheduler` shall publish the carousel unattended and persist `instagramMediaId`.
- **REQ-10 (OKR-2) — Publish observability fields:** WHEN `GET /api/v1/carousels` or `GET /api/v1/carousels/{jobId}` returns a job, `CarouselResponse` shall include `instagramContainerId`, `instagramMediaId`, `dryRun`, `errorMessage`, and `scheduledAt`.
- **REQ-11 — Queue route and job list:** WHEN a user navigates to `/queue` or `/#/queue` (with `HashRouter` direct-path normalization), `carousel-maker-ui` shall fetch `GET /api/v1/carousels` and render each job's HTTPS thumbnail, topic, status badge, `scheduledAt`, `instagramMediaId`, `dryRun` indicator, and `errorMessage`.
- **REQ-12 — Approve and schedule action:** WHEN a user approves a `COMPLETED` job in `/queue`, `carousel-maker-ui` shall submit `POST /api/v1/carousels/{jobId}/approve` with an optional `scheduledAt` timestamp and refresh the job list.
- **REQ-13 — Publish Now and Retry actions:** WHEN a user clicks **Publish Now** on an `APPROVED` job or **Retry** on a `PUBLISH_FAILED` job in `/queue`, `carousel-maker-ui` shall invoke the matching endpoint and disable duplicate clicks while the request is in flight.
- **REQ-21 — Queue action error handling:** IF an approve, publish-now, or retry request fails in `/queue`, THEN `carousel-maker-ui` shall render the HTTP or network error inline without discarding the loaded queue list.
- **REQ-14 — Multipart Studio upload endpoint:** WHEN a client submits `POST /api/v1/carousels/upload` with 1–10 PNG files, `topic`, optional `caption`, `hashtags`, `scheduledAt`, and `approveImmediately`, `insta-api` shall store each PNG via `StorageService` and persist a `COMPLETED` or `APPROVED` `Job` returning `CarouselResponse`.
- **REQ-22 — Upload validation guard:** IF `POST /api/v1/carousels/upload` receives zero files, more than 10 files, or any non-PNG file, THEN `insta-api` shall return HTTP `400 Bad Request` without persisting a job.
- **REQ-15 — Direct Studio publish trigger:** WHEN a user clicks **Publish / Schedule to Instagram** in `/` or `/auto`, `carousel-maker-ui` shall capture `#slide-1`..`#slide-5` at the active aspect ratio (`1:1` `1080×1080` or `4:5` `1080×1350`), upload them with `caption`, `hashtags`, and optional `scheduledAt` to `POST /api/v1/carousels/upload`, and link to the created job in `/#/queue`.
- **REQ-16 (OKR-3) — Upload failure handling:** IF any slide capture fails or `POST /api/v1/carousels/upload` returns an error, THEN `carousel-maker-ui` shall abort without creating a partial job, restore button state, and display the failing slide number or API error message inline.

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **S1** | Backend publish hardening, env wiring, dry-run mode & setup doc (`insta-api`) | REQ-01, REQ-02, REQ-03, REQ-04, REQ-05, REQ-06, REQ-17, REQ-18 | INV-1, INV-2, INV-3, INV-4 | OKR-1, OKR-2 |
| **S2** | `Publish Now`, `Retry`, observability fields & unattended live post proof (`insta-api`) | REQ-07, REQ-08, REQ-09, REQ-10, REQ-19, REQ-20 | INV-1, INV-2, INV-3, INV-4 | OKR-1, OKR-2 |
| **S3** | Publish & Schedule Queue UI (`/queue` in `carousel-maker-ui`) | REQ-11, REQ-12, REQ-13, REQ-21 | INV-4, INV-5 | OKR-3 |
| **S4** | Direct Studio PNG upload from `/` and `/auto` to Cloudinary & Instagram queue | REQ-14, REQ-15, REQ-16, REQ-22 | INV-2, INV-3, INV-4, INV-5 | OKR-3 |

## Done when

- `insta-api` unit tests (`./gradlew.bat test`) prove HTTPS rejection, child+parent container polling and failure handling, idempotent retry from persisted `instagramContainerId`, `instagram.dry-run` safety (`INV-1`), and `publish-now`/`retry`/upload endpoints (`OKR-2`).
- `docs/instagram-publishing-setup.md`, `docs/specs/automation_spec.md` §3C, `.env.example`, and `docker-compose.yml` document and wire all publishing variables with zero committed secrets (`INV-3`).
- At least one scheduled carousel publishes unattended to the live Instagram account with Cloudinary HTTPS URLs and persisted `instagramMediaId`, and the owner/agent checks off Phase 3 in `docs/specs/TODO.md` (`OKR-1`).
- `/queue` (reachable via `/queue` and `/#/queue`) supports listing, approving/scheduling, **Publish Now**, and **Retry**, and `/` + `/auto` upload exact `1:1`/`4:5` Studio PNGs cleanly with `node --test`, `tsc --noEmit`, `oxlint`, and `vite build` exiting `0` (`OKR-3`, `INV-5`).

## Boundaries

- Non-goal: `auth-service` JWT/RBAC resource-server wiring in `insta-api` (tracked separately).
- Non-goal: Re-enabling `renderer` in `docker-compose.yml` (backend-generated posts stay on Thymeleaf `v1` fallback; S4 uploads pixel-exact Studio PNGs).
- Non-goal: Instagram Analytics dashboard upgrades, multi-account management, Reels, or Stories.
- Touch point: `insta-api` `StorageService` / `CloudinaryStorageService` — consumed by S4 upload endpoint; owner: `epic-instagram-publishing`.
- Touch point: `carousel-maker-ui/src/utils/exportCarousel.ts` — consumed by S4 to capture 5 PNG blobs at the active aspect ratio; owner: `epic-instagram-publishing`.

## References

- spec — `docs/specs/automation_spec.md`, sections 3C and 3D
- spec — `docs/specs/TODO.md`, Phase 3
- setup — `docs/cloudinary-setup.md`
- design — `carousel-maker-ui/DESIGN.md`
- code — `insta-api/src/main/java/com/instaworkflow/api/service/InstagramPublisherService.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/service/PublisherScheduler.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java`
- code — `insta-api/src/main/resources/application.properties`
- code — `docker-compose.yml`
- code — `.env.example`
- code — `carousel-maker-ui/src/AppRouter.tsx`
- code — `carousel-maker-ui/src/services/instaApi.ts`
- code — `carousel-maker-ui/src/utils/exportCarousel.ts`

## Notes

- Decision: 2026-12-25 — User chose option C: harden and prove backend unattended publishing first (`S1 -> S2`), then build Queue UI and direct Studio PNG upload (`S3 -> S4`).
- Decision: 2026-12-25 — User confirmed scope includes unattended live Instagram post proof, dry-run/sandbox mode, and manual `Publish Now` / `Retry` controls.
- Decision: 2026-12-25 — User confirmed live Instagram Business/Creator Account ID, access token, and Cloudinary credentials are available for S2 verification; `auth-service` JWT protection remains a separate epic.
- Decision: 2026-12-25 — User chose to keep `renderer` disabled in `docker-compose.yml` for now (backend posts use Thymeleaf `v1`; S4 uploads pixel-exact Studio PNGs).
- Decision: 2026-12-25 — Queue **Retry** defaults to resuming from saved `instagramContainerId`, with an optional "Reset Container" toggle sending `?resetContainer=true`.
- Decision: 2026-12-25 — `instagram.dry-run` leaves jobs in `APPROVED` (no new `JobStatus` enum), and `CarouselResponse.dryRun` mirrors the active global `instagram.dry-run` config flag (Option B; no new DB column).
- Decision: 2026-12-25 — `INSTAGRAM_API_URL` is env-configurable (replacing hardcoded `v19.0` with a currently supported Meta Graph API version verified during S1).
- Decision: 2026-12-25 — `/queue` reuses `carousel-maker-ui/DESIGN.md` Go-AI Tech Neon tokens directly; no separate Sally (`bmad-agent-ux-designer`) UX mockup pass required.
- Assumption: S4 shares one Publish/Schedule modal component across `/` and `/auto` and raises Spring multipart upload limits so five `1080×1350` PNGs upload cleanly.
- Risk note (high): Because S2 publishes to a real Instagram account, run `S1` + `S2` in `INSTAGRAM_DRY_RUN=true` first and inspect the logged payload + Cloudinary HTTPS URLs before flipping `INSTAGRAM_DRY_RUN=false` for the live unattended test.
