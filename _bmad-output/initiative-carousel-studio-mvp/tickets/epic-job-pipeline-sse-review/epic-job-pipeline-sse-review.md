---
type: epic
title: "Backend job pipeline and SSE review"
parent: "initiative-carousel-studio-mvp"
covers: ["CAP-2"]
okrs: ["OKR-2"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-4", "INV-5"]
sources:
  - _bmad-output/initiative-carousel-studio-mvp/initiative-carousel-studio-mvp.md
  - _bmad-output/epic-instagram-publishing/epic-instagram-publishing.md
  - docs/specs/automation_spec.md
  - insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java
  - insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/JobEventService.java
  - insta-api/src/main/java/com/instaworkflow/api/dto/GenerationRequest.java
  - carousel-maker-ui/src/pages/QueuePage.tsx
  - carousel-maker-ui/src/services/instaApi.ts
  - carousel-maker-ui/src/utils/draftStore.ts
  - carousel-maker-ui/src/utils/slideBlockAdapter.ts
companions:
  - carousel-maker-ui/DESIGN.md
after:
  - epic-saved-drafts-library
  - epic-variable-deck-composer
refined: true
risk: medium
---

# Backend job pipeline and SSE review

## Description

Extend `/queue` (beyond the completed `epic-instagram-publishing` baseline) so creators can trigger async `POST /api/v1/carousels` generation jobs, stream live SSE status updates (`GET /api/v1/carousels/{jobId}/events`), inspect `qaScore`/`qaNotes`/`pdfUrl`/`errorMessage`, and reopen a job's `carouselJson` in Studio as an editable draft via `E01`'s `importCarouselDraft` and `E03`'s unified `SlideBlock` schema. Owns the extended `/queue` workspace, shared `instaApi.ts` helpers, and the reusable `reopenJobInStudio` contract consumed by `E05` and `E06`.

## Outcome

Creators can kick off, monitor live, QA-review, and reopen server-side carousel jobs right inside `carousel-maker-ui` without falling back to `renderer/src/studio.html` or manual JSON copying.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-2 | Backend generation/review workflow coverage in `carousel-maker-ui` | `/queue` lists/approves/publishes/retries; no async trigger, SSE stream, QA view, or reopen action | Trigger `POST /api/v1/carousels` and display live SSE job status | Show `qaScore`, `qaNotes`, `pdfUrl`, and error details in `/queue` | One-click reopen of job `carouselJson` in Studio as an editable draft | Unit tests (`node --test`) + live API/SSE/browser check | S1, S2 |

## Invariants

- **INV-1 — Existing Studio & API compatibility:** `carousel-maker-ui` shall keep existing routes (`/`, `/auto`, `/queue`), legacy 5-slide JSON (`slide1`–`slide5`), `1:1`/`4:5` export behavior, and `insta-api` endpoint contracts backwards-compatible.
- **INV-2 — Export fidelity:** Exported PNG, `.zip`, `PDF`, and direct Studio upload outputs shall never include preview-only editor chrome, drag handles, or overflow badges.
- **INV-3 — No duplicate publishing scope:** Epics in this initiative shall reuse `epic-instagram-publishing`'s `/queue` job list, approve, publish-now, retry, and `/api/v1/carousels/upload` flows rather than re-implementing them.
- **INV-4 — Credential and tenant boundary:** `carousel-maker-ui` shall not store Meta/Cloudinary/Gemini secrets or invent auth flows while `auth-service` JWT wiring in `insta-api` remains pending.
- **INV-5 — Graceful backend degradation:** IF `insta-api` is unreachable or returns non-2xx/SSE errors, THEN `carousel-maker-ui` shall surface actionable inline errors without overwriting or discarding locally saved drafts or brand kits.

## Requirements

- **E04-REQ-01 — Async job submission:** WHEN a creator submits the **New Generation Job** form in `/queue` with non-blank `topic`, `pillar`, and `tone` (plus optional `targetDate` and `templateName`), `instaApi.ts` shall call `POST /api/v1/carousels` (`202 Accepted`), prepend the returned `PENDING` job into the queue cache, and surface validation/`400`/network errors inline without clearing existing jobs or local drafts.
- **E04-REQ-02 — Live SSE status streaming:** WHILE a job is in flight (`PENDING`, `GENERATING`, `RENDERING`, `PUBLISHING`), `/queue` shall subscribe to `GET /api/v1/carousels/{jobId}/events`, parse named `status` SSE events (`{ jobId, status, message, timestamp }`), display live status badges with the latest progress message, and update the React Query cache immediately.
- **E04-REQ-03 — SSE lifecycle cleanup & fallback refresh:** The SSE client shall close `EventSource` connections cleanly on terminal states (`COMPLETED`, `FAILED`, `PUBLISHED`, `PUBLISH_FAILED`), component unmount, and fatal stream errors — falling back to `GET /api/v1/carousels/{jobId}` with an inline status/retry indicator when SSE drops (`INV-5`).
- **E04-REQ-04 — QA score, notes, PDF link & error inspection:** Each `/queue` job card shall render `qaScore` (color-coded threshold badge when present), `qaNotes`, a validated `http(s)://` `pdfUrl` link (opening safely in a new tab when present), and full `errorMessage` details for `FAILED` / `PUBLISH_FAILED` jobs.
- **E04-REQ-05 — Reopen job JSON in Studio (`E01` + `E03` + `E05`):** WHEN a creator clicks **Reopen in Studio** on a job with valid `carouselJson` (legacy `slide1`–`slide5` or variable `slides[]`), a shared reusable helper/hook shall parse and validate the payload via `validateGeneratedCarouselPayload`, save it via `importCarouselDraft` (`source: 'imported'`), point Classic Studio's active draft ID to it, and navigate to `/`.
- **E04-REQ-06 — Invalid or missing `carouselJson` guard:** IF a job has missing or invalid `carouselJson`, THEN **Reopen in Studio** shall be disabled or display an actionable inline error without creating a corrupt draft or overwriting the active Studio workspace (`INV-5`).
- **E04-REQ-07 — Existing `/queue` compatibility:** All existing `epic-instagram-publishing` actions (`approve`, `schedule`, `publish-now`, `retry`), dry-run badges, and `AppRouter` routes (`/`, `/auto`, `/queue`) shall keep working unchanged (`INV-1`, `INV-3`).
- **E04-REQ-08 — Edge states:** `/queue` shall render explicit empty-queue, loading-shimmer, and non-destructive API-offline error banners while leaving locally saved drafts and Brand Kits usable (`INV-5`).

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **S1** | Async `POST /api/v1/carousels` trigger and live SSE status streaming in `/queue` with cleanup & fallback refresh | E04-REQ-01, E04-REQ-02, E04-REQ-03, E04-REQ-07, E04-REQ-08 | INV-1, INV-3, INV-4, INV-5 | OKR-2 |
| **S2** | QA score/notes, PDF link & error inspection plus shared one-click **Reopen in Studio** (`E01` + `E03` + `E05` contract) | E04-REQ-04, E04-REQ-05, E04-REQ-06, E04-REQ-07 | INV-1, INV-2, INV-3, INV-5 | OKR-2 |

## Done when

- `/queue` triggers `POST /api/v1/carousels` (`202 Accepted`), streams live SSE status transitions with safe cleanup/fallback, displays `qaScore`/`qaNotes`/`pdfUrl`/`errorMessage`, and reopens valid job `carouselJson` as an editable draft in Studio (`OKR-2`, `INV-3`, `INV-5`).
- All existing `epic-instagram-publishing` `/queue` actions (approve, schedule, publish-now, retry) continue working unchanged (`INV-1`, `INV-3`).
- Shared `reopenJobInStudio` contract is exported and ready for `E05`'s slide-over drawer.
- `node --test`, `tsc --noEmit`, `npm run lint`, and `npm run build` pass in `carousel-maker-ui`.

## Boundaries

- Non-goal: Re-implementing `/queue` base list, approve, publish-now, retry, or `/api/v1/carousels/upload` from `epic-instagram-publishing`.
- Non-goal: `auth-service` JWT resource-server wiring in `insta-api`.
- Non-goal: Changing `GenerationController.java` or `JobEventService.java` wire contracts.
- Non-goal: Mounting `SlideStripBar` on `/#/auto` or adding a CORS-enabled `/api/v1/health` endpoint (tracked as separate follow-up chores per 2026-12-26 decision).
- Touch point: `insta-api` `GenerationController`, `GenerationService`, and `JobEventService` — existing endpoints consumed as-is.
- Touch point: `carousel-maker-ui/src/pages/QueuePage.tsx`, `carousel-maker-ui/src/services/instaApi.ts`, `carousel-maker-ui/src/utils/queueHelpers.ts`, and `carousel-maker-ui/src/utils/draftStore.ts`.

## References

- parent — `_bmad-output/initiative-carousel-studio-mvp/initiative-carousel-studio-mvp.md`, section Capabilities
- epic — `_bmad-output/epic-instagram-publishing/epic-instagram-publishing.md` (done baseline)
- spec — `docs/specs/automation_spec.md`
- companion — `carousel-maker-ui/DESIGN.md`
- code — `insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/service/JobEventService.java`
- code — `carousel-maker-ui/src/pages/QueuePage.tsx`
- code — `carousel-maker-ui/src/services/instaApi.ts`

## Notes

- Decision: 2026-12-26 — Refined without separate `prd-epic`, `ux-epic`, or `arch-epic` (live `GenerationController`/`JobEventService` contracts, `automation_spec.md`, `DESIGN.md`, and `E01`/`E03`/`E05` handoff seams are already settled); approved `S1 → S2` split.
- Decision: 2026-12-26 — Keep deferred `/#/auto` `SlideStripBar` and CORS-enabled `/api/v1/health` out of Epic 4 scope (handle as separate chore PRs if prioritized).
- Technical note: `JobEventService.publish()` completes emitters only on `COMPLETED`, `FAILED`, and `PUBLISHED` (not `APPROVED` or `PUBLISH_FAILED`); client SSE lifecycle must also close cleanly on `PUBLISH_FAILED`, unmount, and fatal stream errors.
- Decision: 2026-12-25 — Approved thin as part of `initiative-carousel-studio-mvp`; `epic-instagram-publishing` baseline is `done` (4/4 stories closed).
