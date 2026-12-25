---
type: epic
title: "Topic discovery and performance analytics dashboard"
parent: "initiative-carousel-studio-mvp"
covers: ["CAP-6"]
okrs: ["OKR-6"]
invariants: ["INV-1", "INV-2", "INV-4", "INV-5"]
sources:
  - _bmad-output/initiative-carousel-studio-mvp/initiative-carousel-studio-mvp.md
  - insta-api/src/main/java/com/instaworkflow/api/controller/DiscoveryController.java
  - insta-api/src/main/java/com/instaworkflow/api/controller/AnalyticsController.java
  - insta-api/src/main/java/com/instaworkflow/api/service/AnalyticsService.java
companions:
  - carousel-maker-ui/DESIGN.md
after:
  - epic-job-pipeline-sse-review
  - epic-content-calendar-views
refined: false
risk: medium
---

# Topic discovery and performance analytics dashboard

## Description

Surface `insta-api`'s existing `POST /api/v1/discovery/trigger` (`202 Accepted`, queues async jobs immediately), `GET /api/v1/analytics/summary` (`totalSamples`, `avgEngagementByPillar`, `recommendedPillar`), and `GET /api/v1/analytics/recommended-pillar` inside `carousel-maker-ui` — adding `@CrossOrigin(origins = "*")` to `DiscoveryController` and `AnalyticsController` — so creators discover repos and choose pillars using real engagement metrics.

## Outcome

Creators can trigger GitHub repo discovery, view pillar engagement performance, and pre-fill Auto-Generate with the recommended pillar directly inside `carousel-maker-ui`.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-6 | Discovery & analytics loop surfaced in `carousel-maker-ui` | `0` UI integration with `/api/v1/discovery` or `/api/v1/analytics` | View `GET /api/v1/analytics/summary` (`totalSamples`, `avgEngagementByPillar`, `recommendedPillar`) | Trigger `POST /api/v1/discovery/trigger` (`202 Accepted`, queues async jobs immediately) and navigate to `/queue` | Pre-fill Auto-Generate with the recommended pillar and refresh insights cleanly | Backend controller CORS tests + UI unit/smoke checks | TBD at slicing |

## Invariants

- **INV-1 — Existing Studio & API compatibility:** `carousel-maker-ui` shall keep existing routes (`/`, `/auto`, `/queue`), legacy 5-slide JSON (`slide1`–`slide5`), `1:1`/`4:5` export behavior, and `insta-api` endpoint contracts backwards-compatible.
- **INV-2 — Export fidelity:** Exported PNG, `.zip`, `PDF`, and direct Studio upload outputs shall never include preview-only editor chrome, drag handles, or overflow badges.
- **INV-4 — Credential and tenant boundary:** `carousel-maker-ui` shall not store Meta/Cloudinary/Gemini secrets or invent auth flows while `auth-service` JWT wiring in `insta-api` remains pending.
- **INV-5 — Graceful backend degradation:** IF `insta-api` is unreachable or returns non-2xx/SSE errors, THEN `carousel-maker-ui` shall surface actionable inline errors without overwriting or discarding locally saved drafts or brand kits.

## Done when

- `DiscoveryController` and `AnalyticsController` allow browser requests via CORS (`@CrossOrigin(origins = "*")` verified by backend tests).
- `carousel-maker-ui` displays `GET /api/v1/analytics/summary`, triggers `POST /api/v1/discovery/trigger` with navigation to `/queue`, and pre-fills Auto-Generate with `recommendedPillar` (`OKR-6`, `INV-5`).
- `node --test`, `npx tsc --noEmit`, `npm run lint`, `npm run build` (in `carousel-maker-ui`), and `./gradlew.bat test` (in `insta-api`) exit `0`.

## Boundaries

- Non-goal: Building a new Instagram Insights scraper or replacing `AnalyticsService` epsilon-greedy recommendation logic.
- Touch point: `insta-api` `DiscoveryController.java` and `AnalyticsController.java` — CORS enablement and consumption.
- Touch point: `carousel-maker-ui/src/AppRouter.tsx` and `carousel-maker-ui/src/services/instaApi.ts` — shared navigation and API client extended after `E04`/`E05`.

## References

- parent — `_bmad-output/initiative-carousel-studio-mvp/initiative-carousel-studio-mvp.md`, section Capabilities
- companion — `carousel-maker-ui/DESIGN.md`
- code — `insta-api/src/main/java/com/instaworkflow/api/controller/DiscoveryController.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/controller/AnalyticsController.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/service/AnalyticsService.java`

## Notes

- Decision: 2026-12-25 — Approved thin as part of `initiative-carousel-studio-mvp`.
- Assumption: `DiscoveryController` and `AnalyticsController` will add `@CrossOrigin(origins = "*")` matching `GenerationController`.
- Open question: Should `E06` add `avgEngagementByTone` to `AnalyticsSummary` or a preview-only discovery endpoint, or stay strictly on existing endpoints (plus CORS)? (Owner: user — deferred as "not sure yet" on 2026-12-25; settle before refining `E06`.)
