---
id: 1
type: story
title: "Async POST /api/v1/carousels trigger and live SSE status streaming in /queue"
parent: "epic-job-pipeline-sse-review"
covers: ["E04-REQ-01", "E04-REQ-02", "E04-REQ-03", "E04-REQ-07", "E04-REQ-08"]
okrs: ["OKR-2"]
invariants: ["INV-1", "INV-3", "INV-4", "INV-5"]
context:
  - carousel-maker-ui/DESIGN.md
  - docs/specs/automation_spec.md
  - insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java
  - insta-api/src/main/java/com/instaworkflow/api/service/JobEventService.java
  - insta-api/src/main/java/com/instaworkflow/api/dto/GenerationRequest.java
  - carousel-maker-ui/src/pages/QueuePage.tsx
  - carousel-maker-ui/src/services/instaApi.ts
  - carousel-maker-ui/src/utils/queueHelpers.ts
after: ["1.1", "3.1"]
refined: true
hitl: false
risk: medium
---

# Async POST /api/v1/carousels trigger and live SSE status streaming in /queue

## Description

Connects `/queue` to `insta-api`'s existing async generation and SSE event endpoints so creators can kick off new carousel jobs and watch status transitions live without leaving the workspace or losing local state.

- **API & SSE helpers:** Adds `submitCarouselJob`, `fetchCarouselJobById`, and `subscribeToJobEvents` (with pure SSE payload parser/validator) in `instaApi.ts`.
- **Queue UI:** Adds a compact **New Generation Job** form on `/queue`, live progress status line on in-flight jobs, graceful `GET /api/v1/carousels/{jobId}` fallback when SSE drops, and clean loading/empty/offline states.

## Requirements

- **E04-REQ-01 — Async job submission:** WHEN a creator submits the **New Generation Job** form with non-blank `topic`, `pillar`, and `tone` (plus optional `targetDate` and `templateName`), `submitCarouselJob` shall POST JSON to `/api/v1/carousels`, validate the `202 Accepted` `CarouselJob` response, and prepend it into the queue cache.
- **E04-REQ-01 — Client validation & non-destructive errors:** IF `topic`, `pillar`, or `tone` is blank or the server returns `400`/non-2xx/network error, THEN the form shall show an inline error message and leave existing queue rows and local drafts untouched (`INV-5`).
- **E04-REQ-02 — Live SSE streaming:** WHILE a job status is non-terminal (`PENDING`, `GENERATING`, `RENDERING`, `PUBLISHING`), `/queue` shall open an `EventSource` to `/api/v1/carousels/{jobId}/events`, parse named `status` events (`{ jobId, status, message, timestamp }`), update the job's status badge in React Query immediately, and render the latest progress message inline.
- **E04-REQ-03 — Clean teardown & fallback refresh:** WHEN a job reaches a terminal state (`COMPLETED`, `FAILED`, `PUBLISHED`, `PUBLISH_FAILED`) OR `/queue` unmounts OR the SSE stream errors, the client shall close the `EventSource`; on stream error for an in-flight job, it shall fall back to `fetchCarouselJobById` and show a non-blocking inline reconnect/fallback indicator (`INV-5`).
- **E04-REQ-07 — Preserve existing queue actions:** All existing `epic-instagram-publishing` actions (`approve`, `schedule`, `publish-now`, `retry`), dry-run badges, and `AppRouter` routes (`/`, `/auto`, `/queue`) shall keep working unchanged (`INV-1`, `INV-3`).
- **E04-REQ-08 — Edge states:** `/queue` shall render explicit loading shimmer cards, empty-queue guidance pointing to **New Generation Job**, and non-destructive API-offline recovery banner with retry (`INV-5`).

## Invariants & Boundaries

- Binding invariants: `INV-1` (routes & API compatibility), `INV-3` (reuse existing `/queue` actions), `INV-4` (no secrets or cloud auth), `INV-5` (graceful backend degradation)
- Must not change: `GenerationController.java` or `JobEventService.java` wire contracts.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E04-REQ-01 | Submit valid `{ topic, pillar, tone }` vs blank `pillar` | Valid POSTs to `/api/v1/carousels` and prepends `PENDING` job; blank shows inline validation without fetch | `node --test` + browser check |
| E04-REQ-02 | Emit SSE `status` events `GENERATING` → `RENDERING` → `COMPLETED` | Job card badge and progress message update live; query cache synced | `node --test` + browser CDP check |
| E04-REQ-03 | Simulate SSE stream error on `GENERATING` job | `EventSource.close()` called; `GET /api/v1/carousels/{jobId}` fallback refreshes job; non-blocking warning shown | `node --test` + browser CDP check |
| E04-REQ-07 | Existing approve/publish-now/retry tests & controls | All existing queue tests and controls continue passing | `node --test` |
| E04-REQ-08 | Empty `[]` and network-failed `GET /api/v1/carousels` | Empty starter card / non-destructive offline banner with Retry | Browser CDP check |

Verify: Open `/#/queue`, submit a job against mocked or live `insta-api`, watch SSE `status` events update live through `COMPLETED`, simulate an SSE drop to confirm fallback refresh, and verify existing queue actions remain intact.

## References

- parent — `_bmad-output/initiative-carousel-studio-mvp/tickets/epic-job-pipeline-sse-review/epic-job-pipeline-sse-review.md`, section Requirements
- spec — `docs/specs/automation_spec.md`
- code — `insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/service/JobEventService.java`
