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
  - insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java
companions:
  - carousel-maker-ui/DESIGN.md
after:
  - epic-saved-drafts-library
  - epic-variable-deck-composer
refined: false
risk: medium
---

# Backend job pipeline and SSE review

## Description

Extend `/queue` (beyond the completed `epic-instagram-publishing` baseline) so creators can trigger async `POST /api/v1/carousels` generation jobs, stream live SSE status updates (`GET /api/v1/carousels/{jobId}/events`), inspect `qaScore`/`qaNotes`/`pdfUrl`, and reopen a job's `carouselJson` in Studio as an editable draft. Owns the extended `/queue` workspace, `AppRouter.tsx` nav updates, and shared `instaApi.ts` helpers consumed by `E05` and `E06`.

## Outcome

Creators can kick off, monitor live, QA-review, and reopen server-side carousel jobs right inside `carousel-maker-ui` without falling back to `renderer/src/studio.html` or manual JSON copying.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-2 | Backend generation/review workflow coverage in `carousel-maker-ui` | `/queue` lists/approves/publishes/retries; no async trigger, SSE stream, or QA view | Trigger `POST /api/v1/carousels` and display live SSE job status | Show `qaScore`, `qaNotes`, `pdfUrl`, and error details in `/queue` | One-click reopen of job `carouselJson` in Studio as an editable draft | Unit tests + live API/SSE check | TBD at slicing |

## Invariants

- **INV-1 — Existing Studio & API compatibility:** `carousel-maker-ui` shall keep existing routes (`/`, `/auto`, `/queue`), legacy 5-slide JSON (`slide1`–`slide5`), `1:1`/`4:5` export behavior, and `insta-api` endpoint contracts backwards-compatible.
- **INV-2 — Export fidelity:** Exported PNG, `.zip`, `PDF`, and direct Studio upload outputs shall never include preview-only editor chrome, drag handles, or overflow badges.
- **INV-3 — No duplicate publishing scope:** Epics in this initiative shall reuse `epic-instagram-publishing`'s `/queue` job list, approve, publish-now, retry, and `/api/v1/carousels/upload` flows rather than re-implementing them.
- **INV-4 — Credential and tenant boundary:** `carousel-maker-ui` shall not store Meta/Cloudinary/Gemini secrets or invent auth flows while `auth-service` JWT wiring in `insta-api` remains pending.
- **INV-5 — Graceful backend degradation:** IF `insta-api` is unreachable or returns non-2xx/SSE errors, THEN `carousel-maker-ui` shall surface actionable inline errors without overwriting or discarding locally saved drafts or brand kits.

## Done when

- `/queue` triggers `POST /api/v1/carousels`, streams live SSE status transitions, displays `qaScore`/`qaNotes`/`pdfUrl`, and reopens job `carouselJson` as an editable draft in Studio (`OKR-2`, `INV-3`, `INV-5`).
- All existing `epic-instagram-publishing` `/queue` actions (approve, schedule, publish-now, retry) continue working unchanged (`INV-1`, `INV-3`).
- `node --test`, `npx tsc --noEmit`, `npm run lint`, and `npm run build` pass in `carousel-maker-ui`.

## Boundaries

- Non-goal: Re-implementing `/queue` base list, approve, publish-now, retry, or `/api/v1/carousels/upload` from `epic-instagram-publishing`.
- Non-goal: `auth-service` JWT resource-server wiring in `insta-api`.
- Touch point: `insta-api` `GenerationController` / `GenerationService` — existing `POST /api/v1/carousels` and `GET /api/v1/carousels/{jobId}/events` endpoints consumed as-is.
- Touch point: `carousel-maker-ui/src/AppRouter.tsx` and `carousel-maker-ui/src/services/instaApi.ts` — earliest owner in this initiative.

## References

- parent — `_bmad-output/initiative-carousel-studio-mvp/initiative-carousel-studio-mvp.md`, section Capabilities
- epic — `_bmad-output/epic-instagram-publishing/epic-instagram-publishing.md` (done baseline)
- companion — `carousel-maker-ui/DESIGN.md`
- code — `insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java`

## Notes

- Decision: 2026-12-25 — Approved thin as part of `initiative-carousel-studio-mvp`; `epic-instagram-publishing` baseline is `done` (4/4 stories closed).
