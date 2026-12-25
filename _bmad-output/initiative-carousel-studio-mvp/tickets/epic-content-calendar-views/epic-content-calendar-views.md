---
type: epic
title: "Content calendar and scheduling views"
parent: "initiative-carousel-studio-mvp"
covers: ["CAP-3"]
okrs: ["OKR-3"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-4", "INV-5"]
sources:
  - _bmad-output/initiative-carousel-studio-mvp/initiative-carousel-studio-mvp.md
  - _bmad-output/epic-instagram-publishing/epic-instagram-publishing.md
  - insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java
  - insta-api/src/main/java/com/instaworkflow/api/entity/JobStatus.java
companions:
  - carousel-maker-ui/DESIGN.md
after:
  - epic-job-pipeline-sse-review
refined: false
risk: low
---

# Content calendar and scheduling views

## Description

Extend `/queue` (beyond per-row `scheduledAt` approval) with status filtering/grouping (deriving `Scheduled` client-side as `APPROVED` with `scheduledAt != null`), a month/week calendar and timeline view across queued, approved, published, and failed posts, and in-calendar rescheduling wired to `POST /api/v1/carousels/{jobId}/approve`. Leaves the shared `AppRouter.tsx` and `instaApi.ts` extensions ready for `E06`.

## Outcome

Creators can see their entire posting pipeline across dates and statuses at a glance and reschedule approved posts directly from the calendar view.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-3 | Content scheduling visibility beyond flat job list | Flat `/queue` list (capped at top 20 recent jobs) with `datetime-local` input on `COMPLETED` only | Status-grouped/filtered queue (`Awaiting`, `Approved`, derived `Scheduled`, `Published`, `Failed`) | Month/week calendar view displaying scheduled and published jobs | In-calendar rescheduling wired to `POST /api/v1/carousels/{jobId}/approve` | Unit tests + live browser check | TBD at slicing |

## Invariants

- **INV-1 — Existing Studio & API compatibility:** `carousel-maker-ui` shall keep existing routes (`/`, `/auto`, `/queue`), legacy 5-slide JSON (`slide1`–`slide5`), `1:1`/`4:5` export behavior, and `insta-api` endpoint contracts backwards-compatible.
- **INV-2 — Export fidelity:** Exported PNG, `.zip`, `PDF`, and direct Studio upload outputs shall never include preview-only editor chrome, drag handles, or overflow badges.
- **INV-3 — No duplicate publishing scope:** Epics in this initiative shall reuse `epic-instagram-publishing`'s `/queue` job list, approve, publish-now, retry, and `/api/v1/carousels/upload` flows rather than re-implementing them.
- **INV-4 — Credential and tenant boundary:** `carousel-maker-ui` shall not store Meta/Cloudinary/Gemini secrets or invent auth flows while `auth-service` JWT wiring in `insta-api` remains pending.
- **INV-5 — Graceful backend degradation:** IF `insta-api` is unreachable or returns non-2xx/SSE errors, THEN `carousel-maker-ui` shall surface actionable inline errors without overwriting or discarding locally saved drafts or brand kits.

## Done when

- `/queue` offers status filters/grouping (including derived `Scheduled` = `APPROVED` + `scheduledAt != null`), a month/week calendar view, and rescheduling via `POST /api/v1/carousels/{jobId}/approve` (`OKR-3`, `INV-3`, `INV-5`).
- `node --test`, `npx tsc --noEmit`, `npm run lint`, and `npm run build` pass in `carousel-maker-ui`.

## Boundaries

- Non-goal: Re-implementing `PublisherScheduler` or `approveJob` backend publishing logic.
- Non-goal: Adding a `SCHEDULED` enum value to `JobStatus.java`.
- Touch point: `insta-api` `GenerationService.listRecentJobs()` — currently capped at top 20 recent jobs (see open question below).

## References

- parent — `_bmad-output/initiative-carousel-studio-mvp/initiative-carousel-studio-mvp.md`, section Capabilities
- companion — `carousel-maker-ui/DESIGN.md`
- code — `insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/entity/JobStatus.java`

## Notes

- Decision: 2026-12-25 — Run Sally (`bmad-agent-ux-designer`) for mockups before refining/slicing this epic.
- Decision: 2026-12-25 — Interactive HTML mockup approved (`_bmad-output/initiative-carousel-studio-mvp/mockups/carousel-studio-mvp-prototype.html`, `E05` surface) and studio-shell tokens added to `carousel-maker-ui/DESIGN.md` (`0.2.0-alpha`); ready for Sofia (`bmad-agent-po`) to refine & slice.
- Decision: 2026-12-25 — Add month/date-range query pagination (`GET /api/v1/carousels?from=...&to=...`) to lift the current top-20 cap in `GenerationService.listRecentJobs()`.
- Decision: 2026-12-25 — Approved thin as part of `initiative-carousel-studio-mvp`.
