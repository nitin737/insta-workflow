---
id: 2
type: story
title: "Add publish-now and retry endpoints and prove one unattended live Instagram post"
parent: "epic-instagram-publishing"
covers: ["REQ-07", "REQ-08", "REQ-09", "REQ-10", "REQ-19", "REQ-20"]
okrs: ["OKR-1", "OKR-2"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-4"]
context:
  - insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java
  - insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/PublisherScheduler.java
  - insta-api/src/main/java/com/instaworkflow/api/entity/Job.java
  - docs/specs/TODO.md
after: [1]
refined: true
hitl: true
risk: high
---

# Add publish-now and retry endpoints and prove one unattended live Instagram post

## Description

Build on Story 1's hardened publisher to expose manual `publish-now`, `retry`, and publishing telemetry fields (`CarouselResponse`) consumed by Story 3's `/queue` UI, then close the Phase 3 milestone by proving one real scheduled post goes live unattended on Instagram. A person supplies live Cloudinary and Meta credentials in `.env` and verifies the live post (plus checks off `docs/specs/TODO.md` Phase 3).

## Requirements

- **REQ-07 — Publish-now endpoint:** WHEN `POST /api/v1/carousels/{jobId}/publish-now` is called for an `APPROVED` job, `GenerationController` shall immediately trigger publishing and emit `PUBLISHING -> PUBLISHED` or `PUBLISH_FAILED` events.
- **REQ-19 — Publish-now state guard:** IF `POST /api/v1/carousels/{jobId}/publish-now` is called for a job whose status is not `APPROVED`, THEN `GenerationController` shall return HTTP `409 Conflict`.
- **REQ-08 — Retry endpoint:** WHEN `POST /api/v1/carousels/{jobId}/retry` is called for a `PUBLISH_FAILED` job, `GenerationController` shall transition it to `APPROVED`, clear `errorMessage`, and clear `instagramContainerId` when `?resetContainer=true`.
- **REQ-20 — Retry state guard:** IF `POST /api/v1/carousels/{jobId}/retry` is called for a job whose status is not `PUBLISH_FAILED`, THEN `GenerationController` shall return HTTP `409 Conflict`.
- **REQ-09 (OKR-1) — Unattended live post proof:** WHEN a scheduled `APPROVED` job reaches `scheduledAt` with `SCHEDULING_ENABLED=true`, `USE_CLOUDINARY=true`, and `INSTAGRAM_DRY_RUN=false`, `PublisherScheduler` shall publish the carousel unattended and persist `instagramMediaId`.
- **REQ-10 (OKR-2) — Publish observability fields:** WHEN `GET /api/v1/carousels` or `GET /api/v1/carousels/{jobId}` returns a job, `CarouselResponse` shall include `instagramContainerId`, `instagramMediaId`, `dryRun`, `errorMessage`, and `scheduledAt`.

## Invariants & Boundaries

- Binding invariants: `INV-1` (Dry-run safety), `INV-2` (Public HTTPS media only), `INV-3` (Credential hygiene), `INV-4` (Non-goal boundaries).
- Must not change: Existing `POST /api/v1/carousels/{jobId}/approve` contract, `auth-service` non-goal, and disabled `renderer` in `docker-compose.yml`.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| REQ-07 / REQ-19 | `POST /publish-now` on `APPROVED` vs. `COMPLETED` job | `APPROVED` triggers publish and status events; `COMPLETED` returns HTTP `409` | MockMvc / service test (`./gradlew.bat test`) |
| REQ-08 / REQ-20 | `POST /retry` on `PUBLISH_FAILED` (with/without `?resetContainer=true`) vs. `PUBLISHED` | Transitions to `APPROVED`, clears `errorMessage` (and container ID when requested); `PUBLISHED` returns HTTP `409` | MockMvc / service test (`./gradlew.bat test`) |
| REQ-09 | Owner enables live `.env` creds, passes dry-run first, then schedules one `APPROVED` job ~2 min ahead with `INSTAGRAM_DRY_RUN=false` | `PublisherScheduler` publishes unattended and persists `instagramMediaId`; owner/agent checks off Phase 3 in `docs/specs/TODO.md` | Live end-to-end check (`hitl`) |
| REQ-10 | `GET /api/v1/carousels` and `GET /api/v1/carousels/{jobId}` | JSON includes `instagramContainerId`, `instagramMediaId`, `dryRun`, `errorMessage`, `scheduledAt` | Controller test + live curl |

Verify: Pass `.\gradlew.bat test` inside `insta-api/`, run one full `INSTAGRAM_DRY_RUN=true` scheduled cycle, then switch to `INSTAGRAM_DRY_RUN=false`, schedule one job ~2 minutes ahead, confirm it transitions to `PUBLISHED` unattended with a live Instagram media ID, and check off Phase 3 in `docs/specs/TODO.md`.

## References

- parent — `_bmad-output/epic-instagram-publishing/epic-instagram-publishing.md`, section Requirements
- spec — `docs/specs/TODO.md`, Phase 3
- code — `insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/entity/Job.java`

## Notes

- High-risk extra check: Never flip `INSTAGRAM_DRY_RUN=false` until the same job completes one `INSTAGRAM_DRY_RUN=true` pass confirming HTTPS Cloudinary URLs and formatted caption/hashtags in logs.
- Human step (`hitl: true`): Owner configures live `CLOUDINARY_*`, `INSTAGRAM_ACCOUNT_ID`, and `INSTAGRAM_ACCESS_TOKEN` in local `.env`, verifies the live post appears correctly on Instagram, and signs off checking off `docs/specs/TODO.md` Phase 3.
- Decision: 2026-12-25 — `CarouselResponse.dryRun` mirrors the active global `instagram.dry-run` config flag (Option B; no new DB column on `Job`).
