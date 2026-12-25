---
id: 3
type: story
title: "Build publish and schedule queue UI in carousel-maker-ui"
parent: "epic-instagram-publishing"
covers: ["REQ-11", "REQ-12", "REQ-13", "REQ-21"]
okrs: ["OKR-3"]
invariants: ["INV-4", "INV-5"]
context:
  - carousel-maker-ui/DESIGN.md
  - carousel-maker-ui/src/AppRouter.tsx
  - carousel-maker-ui/src/services/instaApi.ts
  - insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java
after: [2]
refined: true
hitl: false
risk: medium
---

# Build publish and schedule queue UI in carousel-maker-ui

## Description

Add a `/queue` workspace in `carousel-maker-ui` (styled with Go-AI Tech Neon tokens from `DESIGN.md` and normalizing direct `/queue` paths under `HashRouter`) consuming Story 2's `publish-now`, `retry`, and observability fields. Also provides the target `/#/queue` page that Story 4 deep-links into after uploading Studio PNGs.

## Requirements

- **REQ-11 — Queue route and job list:** WHEN a user navigates to `/queue` or `/#/queue`, `carousel-maker-ui` shall fetch `GET /api/v1/carousels` and display each job's HTTPS thumbnail, topic, status badge, `scheduledAt`, `instagramMediaId`, `dryRun` indicator, and `errorMessage` (normalizing `/queue` and `/queue/` paths under `HashRouter`).
- **REQ-12 — Approve and schedule action:** WHEN a user approves a `COMPLETED` job in `/queue`, `carousel-maker-ui` shall call `POST /api/v1/carousels/{jobId}/approve` with optional `scheduledAt` and refresh the job list.
- **REQ-13 — Publish Now and Retry actions:** WHEN a user clicks **Publish Now** (`APPROVED`) or **Retry** (`PUBLISH_FAILED`) in `/queue`, `carousel-maker-ui` shall call the matching endpoint and disable duplicate clicks while the request is pending.
- **REQ-21 — Queue action error handling:** IF an approve, publish-now, or retry request fails, THEN `/queue` shall display the HTTP or network error inline without discarding the loaded queue list.

## Invariants & Boundaries

- Binding invariants: `INV-4` (Non-goal boundaries), `INV-5` (Existing Studio & API contracts).
- Must not change: Existing `/` and `/auto` routes, `localStorage` keys, or existing PNG/ZIP/PDF downloads.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| REQ-11 | Visit `/queue` and `/#/queue` with jobs across all statuses | Route normalizes cleanly; HTTPS thumbnails, status badges, `scheduledAt`, `dryRun`, `instagramMediaId`, and `errorMessage` render | Unit tests + live browser check |
| REQ-12 | Approve a `COMPLETED` job with and without `scheduledAt` | Sends `POST /api/v1/carousels/{jobId}/approve` with matching payload and refreshes row to `APPROVED` | Unit tests + live browser check |
| REQ-13 / REQ-21 | Click Publish Now (`APPROVED`) / Retry (`PUBLISH_FAILED`); simulate HTTP `409`/network error | Disables button while pending, calls matching endpoint, renders inline error while keeping queue rows visible | Unit tests + live browser check |

Verify: Run `node --test tests/*.test.ts`, `npx tsc --noEmit`, `npm run lint`, and `npm run build` in `carousel-maker-ui/`, then inspect both `/queue` and `/#/queue` in headless Chrome with `0` console/page errors.

## References

- parent — `_bmad-output/epic-instagram-publishing/epic-instagram-publishing.md`, section Requirements
- design — `carousel-maker-ui/DESIGN.md`
- code — `carousel-maker-ui/src/AppRouter.tsx`
- code — `carousel-maker-ui/src/services/instaApi.ts`
- code — `insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java`

## Notes

- Decision: 2026-12-25 — `/queue` reuses `carousel-maker-ui/DESIGN.md` Go-AI Tech Neon tokens and existing nav/alert/button styles; no separate Sally (`bmad-agent-ux-designer`) UX mockup pass required.
- Decision: 2026-12-25 — Default **Retry** calls `POST /api/v1/carousels/{jobId}/retry` (resuming from saved `instagramContainerId`), with an optional "Reset Container" toggle sending `?resetContainer=true`.
