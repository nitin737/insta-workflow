---
type: epic
title: "Content calendar and scheduling views"
parent: "initiative-carousel-studio-mvp"
covers: ["CAP-3"]
okrs: ["OKR-3"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-4", "INV-5"]
sources:
  - _bmad-output/initiative-carousel-studio-mvp/initiative-carousel-studio-mvp.md
  - _bmad-output/initiative-carousel-studio-mvp/mockups/carousel-studio-mvp-prototype.html
  - _bmad-output/epic-instagram-publishing/epic-instagram-publishing.md
  - insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java
  - insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java
  - insta-api/src/main/java/com/instaworkflow/api/repository/JobRepository.java
  - insta-api/src/main/java/com/instaworkflow/api/entity/Job.java
  - insta-api/src/main/java/com/instaworkflow/api/entity/JobStatus.java
  - carousel-maker-ui/src/pages/QueuePage.tsx
  - carousel-maker-ui/src/services/instaApi.ts
companions:
  - carousel-maker-ui/DESIGN.md
  - _bmad-output/initiative-carousel-studio-mvp/mockups/carousel-studio-mvp-prototype.html
after:
  - epic-job-pipeline-sse-review
refined: true
risk: low
---

# Content calendar and scheduling views

## Description

Extend `/queue` (beyond per-row `scheduledAt` approval) with an additive date-range query on `GET /api/v1/carousels?from=&to=`, status filtering/grouping (deriving `Scheduled` client-side as `APPROVED` with `scheduledAt != null`), Month/Week/Timeline/List calendar views with range pagination, and in-calendar rescheduling (drag-and-drop plus slide-over drawer) wired to `POST /api/v1/carousels/{jobId}/approve`. Leaves shared `AppRouter.tsx` and `instaApi.ts` extensions ready for `E06`.

## Outcome

Creators can see their entire posting pipeline across months, weeks, and statuses at a glance and reschedule approved or completed posts directly from the calendar without losing track of older jobs past the top-20 cap.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-3 | Content scheduling visibility beyond flat job list | Flat `/queue` list (capped at top 20 recent jobs) with `datetime-local` input on `COMPLETED` only | Status-grouped/filtered queue (`Awaiting`, `Approved`, derived `Scheduled`, `Published`, `Failed`) | Month/week calendar view displaying scheduled and published jobs | In-calendar rescheduling wired to `POST /api/v1/carousels/{jobId}/approve` | Backend controller/repo tests + UI unit tests + live browser check | S1, S2 |

## Invariants

- **INV-1 — Existing Studio & API compatibility:** `carousel-maker-ui` shall keep existing routes (`/`, `/auto`, `/queue`), legacy 5-slide JSON (`slide1`–`slide5`), `1:1`/`4:5` export behavior, and `insta-api` endpoint contracts backwards-compatible.
- **INV-2 — Export fidelity:** Exported PNG, `.zip`, `PDF`, and direct Studio upload outputs shall never include preview-only editor chrome, drag handles, or overflow badges.
- **INV-3 — No duplicate publishing scope:** Epics in this initiative shall reuse `epic-instagram-publishing`'s `/queue` job list, approve, publish-now, retry, and `/api/v1/carousels/upload` flows rather than re-implementing them.
- **INV-4 — Credential and tenant boundary:** `carousel-maker-ui` shall not store Meta/Cloudinary/Gemini secrets or invent auth flows while `auth-service` JWT wiring in `insta-api` remains pending.
- **INV-5 — Graceful backend degradation:** IF `insta-api` is unreachable or returns non-2xx/SSE errors, THEN `carousel-maker-ui` shall surface actionable inline errors without overwriting or discarding locally saved drafts or brand kits.

## Requirements

- **E05-REQ-01 — Optional date-range query on `GET /api/v1/carousels`:** `GenerationController.listJobs()` shall accept optional `from` and `to` ISO date/datetime query parameters; WHEN omitted, it shall preserve the existing top-20 response (`INV-1`); WHEN supplied, `JobRepository` shall return jobs where `scheduledAt` falls in `[from, to)` OR (`scheduledAt IS NULL` AND `createdAt` falls in `[from, to)`), returning `400` on invalid or inverted ranges (`from >= to`).
- **E05-REQ-02 — Additive `createdAt` field:** `CarouselResponse` in `GenerationController.java` shall expose optional `createdAt` so the calendar can accurately place unscheduled jobs without breaking existing callers (`INV-1`).
- **E05-REQ-03 — Status filters with derived `Scheduled`:** `/queue` shall provide summary counters and filter pills for `All`, `Awaiting`, `Approved`, `Scheduled` (derived client-side as `status === 'APPROVED' && scheduledAt != null`), `Published`, and `Failed` (`FAILED` / `PUBLISH_FAILED`) without adding a `SCHEDULED` enum value to `JobStatus.java`.
- **E05-REQ-04 — Month, Week, Timeline, and List views with range pagination:** `/queue` shall switch cleanly between `Month` (Mon–Sun 7-column grid), `Week`, `Timeline`, and `List` modes with `‹ Prev`, `Next ›`, and `Today` range pagination backed by `fetchCarouselJobs({ from, to })`.
- **E05-REQ-05 — Empty, loading, and API-offline states:** `/queue` shall render skeleton loading grids during range fetches, a clear empty-range state with filter-reset / jump-to-today actions, and a non-destructive inline error banner with retry when `insta-api` is unreachable (`INV-5`).
- **E05-REQ-06 — Slide-over detail & reschedule drawer:** WHEN a creator clicks any calendar event or list row, a slide-over drawer shall display raw `JobStatus` alongside the derived `Scheduled` rule explanation, `qaScore`/`qaNotes`, inline error details, quick schedule preset chips, a `datetime-local` input, `Retry` on failed jobs, and `Reopen in Studio` (reusing `E04`'s reopen hook).
- **E05-REQ-07 (OKR-3) — Drag-and-drop & drawer rescheduling via `approveJob`:** WHEN a creator drops an event pill onto another calendar day cell OR submits a new datetime in the drawer, the UI shall invoke `POST /api/v1/carousels/{jobId}/approve` with the updated local ISO timestamp and refresh the active range view; IF the request fails, THEN it shall keep the job in its prior slot and display an inline error (`INV-3`, `INV-5`).

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **S1** | Additive `GET /api/v1/carousels?from=&to=` + `createdAt` field, status filter pills (derived `Scheduled`), Month/Week/Timeline/List calendar views & range pagination | E05-REQ-01, E05-REQ-02, E05-REQ-03, E05-REQ-04, E05-REQ-05 | INV-1, INV-3, INV-4, INV-5 | OKR-3 |
| **S2** | Slide-over job drawer & drag-and-drop rescheduling wired to `POST /api/v1/carousels/{jobId}/approve`, error rollback & Retry/Reopen actions | E05-REQ-06, E05-REQ-07 | INV-1, INV-2, INV-3, INV-5 | OKR-3 |

## Done when

- `GET /api/v1/carousels` keeps top-20 default behavior and filters accurately when `from`/`to` are supplied (`INV-1`).
- `/queue` offers status filters/grouping (including derived `Scheduled` = `APPROVED` + `scheduledAt != null`), Month/Week/Timeline/List views with range pagination, and drag-and-drop + drawer rescheduling via `POST /api/v1/carousels/{jobId}/approve` (`OKR-3`, `INV-3`, `INV-5`).
- `./gradlew.bat test` passes in `insta-api` and `node --test`, `npx tsc --noEmit`, `npm run lint`, and `npm run build` pass in `carousel-maker-ui`.

## Boundaries

- Non-goal: Re-implementing `PublisherScheduler` or changing `JobStatus.java` to add a `SCHEDULED` enum.
- Non-goal: Adding a `clear-schedule` endpoint or `scheduledAt: null` unscheduling behavior in `approveJob` (reschedule-only in this epic).
- Touch point: `insta-api` `GenerationController.java`, `GenerationService.java`, `JobRepository.java`.
- Touch point: `carousel-maker-ui` `QueuePage.tsx`, `instaApi.ts`, `queueHelpers.ts`.

## References

- parent — `_bmad-output/initiative-carousel-studio-mvp/initiative-carousel-studio-mvp.md`, section Capabilities
- companion — `carousel-maker-ui/DESIGN.md`
- design — `_bmad-output/initiative-carousel-studio-mvp/mockups/carousel-studio-mvp-prototype.html` (`E05` surface)
- code — `insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/repository/JobRepository.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/entity/JobStatus.java`

## Notes

- Decision: 2026-12-25 — Interactive HTML mockup approved (`_bmad-output/initiative-carousel-studio-mvp/mockups/carousel-studio-mvp-prototype.html`, `E05` surface) and studio-shell tokens added to `carousel-maker-ui/DESIGN.md` (`0.2.0-alpha`).
- Decision: 2026-12-25 — Add optional date-range pagination (`GET /api/v1/carousels?from=...&to=...`) matching `scheduledAt` in `[from, to)` OR (`scheduledAt IS NULL` AND `createdAt` in `[from, to)`), add `createdAt` to `CarouselResponse`, and keep `approveJob` reschedule-only (no `clear-schedule` endpoint change in this epic).
- Decision: 2026-12-25 — Refined without separate `prd-epic` / `arch-epic` (zero DB migration; `approveJob` already permits `APPROVED → APPROVED` rescheduling in `GenerationService.java`); approved `S1 → S2` split.
- Decision: 2026-12-25 — Approved thin as part of `initiative-carousel-studio-mvp`.
