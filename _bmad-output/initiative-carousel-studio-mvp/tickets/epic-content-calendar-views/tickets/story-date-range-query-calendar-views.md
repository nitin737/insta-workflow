---
id: 1
type: story
title: "Date-range GET /api/v1/carousels query, status filters, and calendar views"
parent: "epic-content-calendar-views"
covers: ["E05-REQ-01", "E05-REQ-02", "E05-REQ-03", "E05-REQ-04", "E05-REQ-05"]
okrs: ["OKR-3"]
invariants: ["INV-1", "INV-3", "INV-4", "INV-5"]
context:
  - carousel-maker-ui/DESIGN.md
  - _bmad-output/initiative-carousel-studio-mvp/mockups/carousel-studio-mvp-prototype.html
  - insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java
  - insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java
  - insta-api/src/main/java/com/instaworkflow/api/repository/JobRepository.java
  - carousel-maker-ui/src/pages/QueuePage.tsx
  - carousel-maker-ui/src/services/instaApi.ts
  - carousel-maker-ui/src/utils/queueHelpers.ts
after: ["epic-job-pipeline-sse-review"]
refined: true
hitl: false
risk: low
---

# Date-range GET /api/v1/carousels query, status filters, and calendar views

## Description

Lifts the top-20 cap for calendar browsing with an additive date-range query on `insta-api` and adds status filtering plus `Month`, `Week`, `Timeline`, and `List` views to `/queue`.

- **Additive backend query:** Adds optional `from` / `to` parameters and `createdAt` to `GET /api/v1/carousels` while keeping the default top-20 behavior intact (`INV-1`).
- **Derived status & filters:** Adds summary counters and filter pills including client-derived **`Scheduled`** (`APPROVED` with `scheduledAt != null`), with zero changes to `JobStatus.java`.
- **Calendar & states:** Renders Mon–Sun `Month`, `Week`, `Timeline`, and `List` views with `‹ Prev` / `Next ›` / `Today` pagination plus skeleton loading, empty-range, and offline error banners.

## Requirements

- **E05-REQ-01 — Optional range query:** WHEN `GET /api/v1/carousels` omits `from` and `to`, `GenerationController.listJobs()` shall return the existing top-20 jobs ordered by `createdAt` descending.
- **E05-REQ-01 — Range filtering:** WHEN `from` and `to` ISO date/datetime parameters are supplied to `GET /api/v1/carousels`, `JobRepository` shall return jobs where `scheduledAt` is in `[from, to)` OR (`scheduledAt IS NULL` AND `createdAt` is in `[from, to)`).
- **E05-REQ-01 — Invalid range rejection:** IF only one bound is supplied, parsing fails, or `from >= to`, THEN `GenerationController.listJobs()` shall return HTTP `400 Bad Request` with an inline error body.
- **E05-REQ-02 — Additive `createdAt` field:** `CarouselResponse` shall include optional `createdAt` without removing or renaming any existing response fields.
- **E05-REQ-03 — Status filters with derived `Scheduled`:** `/queue` shall render summary counters and filter pills for `All`, `Awaiting`, `Approved`, `Scheduled` (derived client-side as `status === 'APPROVED' && scheduledAt != null`), `Published`, and `Failed` (`FAILED` / `PUBLISH_FAILED`).
- **E05-REQ-04 — Calendar view modes & pagination:** `/queue` shall switch between `Month`, `Week`, `Timeline`, and `List` views with `‹ Prev`, `Next ›`, and `Today` controls querying `fetchCarouselJobs({ from, to })`.
- **E05-REQ-05 — Edge states & graceful degradation:** WHILE fetching a range, `/queue` shall show skeleton placeholders; WHEN zero jobs match, it shall show filter-reset and jump-to-today actions; IF `insta-api` is unreachable, THEN it shall show an inline retry banner without affecting local drafts or brand kits.

## Invariants & Boundaries

- Binding invariants: `INV-1` (backwards-compatible `GET /api/v1/carousels` default), `INV-3` (reuse existing `/queue` job APIs), `INV-4` (no secrets/auth), `INV-5` (graceful backend degradation)
- Must not change: `JobStatus.java` enum values or `PublisherScheduler` scheduling logic.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E05-REQ-01 | `GET /api/v1/carousels` (no params) vs `?from=2026-12-01&to=2027-01-01` | Default returns top 20; ranged returns scheduled + unscheduled-created jobs in Dec 2026 | `./gradlew.bat test` (MockMvc / repo test) |
| E05-REQ-01 | `GET /api/v1/carousels?from=2027-01-01&to=2026-12-01` | Returns HTTP `400` with JSON error message | `./gradlew.bat test` |
| E05-REQ-02 | Inspect response JSON | Contains `createdAt` plus all existing fields | Backend test + `instaApi` unit test |
| E05-REQ-03 | Filter pill `Scheduled` | Matches only `APPROVED` jobs with non-null `scheduledAt` | `node --test` (`queueHelpers`) |
| E05-REQ-04 / E05-REQ-05 | Paginate across months; simulate 503 / empty month | Skeletons, empty state with reset, and inline error banner render cleanly | Live browser check |

Verify: Run `./gradlew.bat test` in `insta-api`, open `/queue` with seeded jobs spanning two months, filter by `Scheduled`, paginate `‹ Prev` / `Next ›` in Month/Week/Timeline/List modes, and test unreachable-API error recovery.

## References

- parent — `_bmad-output/initiative-carousel-studio-mvp/tickets/epic-content-calendar-views/epic-content-calendar-views.md`, section Requirements
- design — `carousel-maker-ui/DESIGN.md`, section Components
- design — `_bmad-output/initiative-carousel-studio-mvp/mockups/carousel-studio-mvp-prototype.html` (`E05` surface)
- code — `insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/repository/JobRepository.java`
