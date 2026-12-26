---
id: 2
type: story
title: "Slide-over job drawer and drag-and-drop rescheduling via approveJob"
parent: "epic-content-calendar-views"
covers: ["E05-REQ-06", "E05-REQ-07"]
okrs: ["OKR-3"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-5"]
context:
  - carousel-maker-ui/DESIGN.md
  - _bmad-output/initiative-carousel-studio-mvp/mockups/carousel-studio-mvp-prototype.html
  - carousel-maker-ui/src/pages/QueuePage.tsx
  - carousel-maker-ui/src/services/instaApi.ts
  - carousel-maker-ui/src/utils/queueHelpers.ts
after: [1]
refined: true
hitl: false
risk: low
---

# Slide-over job drawer and drag-and-drop rescheduling via approveJob

## Description

Makes the calendar from `5.1` directly actionable: creators inspect job details and reschedule posts via a slide-over drawer or by dragging event pills onto another day, wired straight to the existing `approveJob` endpoint.

- **Detail drawer:** Shows raw `JobStatus` alongside the derived `Scheduled` rule explanation, `qaScore`/`qaNotes`, inline error details, quick schedule preset chips, `datetime-local` input, `Retry` for failed jobs, and `Reopen in Studio`.
- **Rescheduling flow:** Dropping a calendar event pill onto another day opens the drawer pre-filled with that target date and existing time; saving calls `POST /api/v1/carousels/{jobId}/approve` and refreshes the range.
- **Failure safety:** Failed `approveJob` requests keep the job in its prior slot and display an inline error message.

## Requirements

- **E05-REQ-06 — Slide-over detail drawer:** WHEN a creator clicks any calendar event pill or queue row, `/queue` shall open a slide-over drawer displaying raw `JobStatus`, the derived `Scheduled` rule note (when applicable), `qaScore`, `qaNotes`, error details, quick preset chips, a `datetime-local` input, `Retry` (on `FAILED` / `PUBLISH_FAILED`), and `Reopen in Studio`.
- **E05-REQ-07 (OKR-3) — Reschedule via drawer:** WHEN a creator submits a valid new datetime in the drawer, `/queue` shall call `POST /api/v1/carousels/{jobId}/approve` with the normalized local ISO timestamp and refresh the active range view.
- **E05-REQ-07 — Drag-and-drop rescheduling:** WHEN a creator drops an event pill onto another day cell in Month or Week view, `/queue` shall open the reschedule drawer pre-filled with the dropped date and the job's existing time component (defaulting to `09:00` if unscheduled).
- **E05-REQ-07 — Rollback on failure:** IF `POST /api/v1/carousels/{jobId}/approve` returns a non-2xx or network error, THEN `/queue` shall leave the job in its previous calendar slot and surface an actionable inline error inside the drawer.

## Invariants & Boundaries

- Binding invariants: `INV-1` (existing routes & compatibility), `INV-2` (export fidelity, zero editor chrome), `INV-3` (reuse existing `approve`/`retry`/`publish-now` endpoints), `INV-5` (graceful backend degradation)
- Must not change: `approveJob` backend semantics (reschedule-only; no `clear-schedule` unscheduling added in this epic) or `PublisherScheduler`.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E05-REQ-06 | Click a derived `Scheduled` job pill | Drawer shows raw `APPROVED`, derived rule note, `qaScore`, `qaNotes`, quick chips, and `Reopen in Studio` | Browser check |
| E05-REQ-07 | Drag pill from Dec 23 to Dec 28 and click Save | `POST /api/v1/carousels/{id}/approve` sends `2026-12-28T09:00:00`; pill moves to Dec 28 | Live browser + API check |
| E05-REQ-07 | Simulate `500`/network error on save | Pill stays on Dec 23; inline error shown inside drawer | Unit test + browser check |

Verify: Click a scheduled job pill in `/queue`, reschedule it via preset chip, drag another job onto a new day and confirm the `POST /approve` update persists after reload, and verify a simulated failure leaves the job in its original date cell.

## References

- parent — `_bmad-output/initiative-carousel-studio-mvp/tickets/epic-content-calendar-views/epic-content-calendar-views.md`, section Requirements
- design — `carousel-maker-ui/DESIGN.md`, section Components
- design — `_bmad-output/initiative-carousel-studio-mvp/mockups/carousel-studio-mvp-prototype.html` (`E05` surface)
- code — `carousel-maker-ui/src/pages/QueuePage.tsx`
- code — `carousel-maker-ui/src/services/instaApi.ts`
