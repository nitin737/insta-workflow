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
  - insta-api/src/main/java/com/instaworkflow/api/service/GitHubDiscoveryService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/GitHubMetadataService.java
  - insta-api/src/main/java/com/instaworkflow/api/entity/PostInsight.java
  - carousel-maker-ui/src/AppRouter.tsx
  - carousel-maker-ui/src/services/instaApi.ts
  - carousel-maker-ui/src/pages/AutoGeneratorPage.tsx
  - carousel-maker-ui/src/utils/queueHelpers.ts
companions:
  - carousel-maker-ui/DESIGN.md
  - _bmad-output/initiative-carousel-studio-mvp/tickets/epic-discovery-analytics-dashboard/api-design-discovery-analytics/api-design-discovery-analytics.md
after:
  - epic-job-pipeline-sse-review
  - epic-content-calendar-views
refined: true
risk: medium
---

# Topic discovery and performance analytics dashboard

## Description

Surface `insta-api` discovery and analytics inside a new `/insights` view in `carousel-maker-ui` — adding wildcard CORS to `DiscoveryController` and `AnalyticsController`, an additive `avgEngagementByTone` breakdown on `AnalyticsSummary`, and a preview-only `GET /api/v1/discovery/preview` endpoint — so creators can inspect pillar/tone engagement, preview GitHub candidates before queueing jobs, and pre-fill Auto-Generate with the recommended pillar or a discovered repo.

## Outcome

Creators can inspect pillar and tone engagement metrics, preview GitHub repository candidates without queueing jobs, trigger async discovery straight into `/queue`, and pre-fill Auto-Generate with the recommended pillar or a candidate repository inside `carousel-maker-ui`.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-6 | Discovery & analytics loop surfaced in `carousel-maker-ui` | `0` UI integration with `/api/v1/discovery` or `/api/v1/analytics`; no tone breakdown or discovery preview endpoint | View `GET /api/v1/analytics/summary` (`totalSamples`, `avgEngagementByPillar`, `avgEngagementByTone`, `recommendedPillar`) with CORS enabled | Preview candidates via `GET /api/v1/discovery/preview` without queueing and trigger `POST /api/v1/discovery/trigger` (`202 Accepted`) with navigation to `/queue` | Pre-fill Auto-Generate (`/auto`) with the recommended pillar or a previewed repo without overwriting unsaved edits | Backend controller/service tests + UI unit/smoke checks | S1, S2 |

## Invariants

- **INV-1 — Existing Studio & API compatibility:** `carousel-maker-ui` shall keep existing routes (`/`, `/auto`, `/queue`), legacy 5-slide JSON (`slide1`–`slide5`), `1:1`/`4:5` export behavior, and `insta-api` endpoint contracts backwards-compatible.
- **INV-2 — Export fidelity:** Exported PNG, `.zip`, `PDF`, and direct Studio upload outputs shall never include preview-only editor chrome, drag handles, or overflow badges.
- **INV-4 — Credential and tenant boundary:** `carousel-maker-ui` shall not store Meta/Cloudinary/Gemini secrets or invent auth flows while `auth-service` JWT wiring in `insta-api` remains pending.
- **INV-5 — Graceful backend degradation:** IF `insta-api` is unreachable or returns non-2xx/SSE errors, THEN `carousel-maker-ui` shall surface actionable inline errors without overwriting or discarding locally saved drafts or brand kits.

## Requirements

- **E06-REQ-01 — Analytics & Discovery CORS enablement:** `AnalyticsController` and `DiscoveryController` shall allow cross-origin browser requests matching `GenerationController` (`INV-1`).
- **E06-REQ-02 (OKR-6) — Additive tone breakdown:** `AnalyticsService.getSummary()` shall include `avgEngagementByTone` alongside `totalSamples`, `avgEngagementByPillar`, and `recommendedPillar` on `GET /api/v1/analytics/summary`, excluding null or blank values from both maps, preserving persisted key casing verbatim, and rounding map averages to 2 decimal places while keeping existing response fields (`INV-1`).
- **E06-REQ-03 (OKR-6) — Preview-only GitHub repo discovery:** WHEN a client requests `GET /api/v1/discovery/preview` with optional `pillar`, `tone`, and `limit` parameters, `DiscoveryController` shall return matching GitHub candidate repositories with `fullName`, `sourceUrl`, `language`, and `alreadyCovered` status without queueing any generation job (`INV-1`).
- **E06-REQ-04 (OKR-6) — Analytics summary dashboard view:** WHEN a creator opens `/insights`, `carousel-maker-ui` shall fetch `GET /api/v1/analytics/summary` and display `totalSamples`, `avgEngagementByPillar`, `avgEngagementByTone`, and `recommendedPillar` with a manual refresh action plus loading and empty-data states.
- **E06-REQ-05 (OKR-6) — Recommended pillar handoff to Auto-Generate:** WHEN a creator selects the recommended pillar action on `/insights`, `carousel-maker-ui` shall navigate to `/auto` with `recommendedPillar` pre-filled in the Pillar field without discarding existing slide JSON or unsaved drafts (`INV-1`, `INV-5`).
- **E06-REQ-06 (OKR-6) — Discovery preview UI & Auto-Generate handoff:** WHEN a creator runs discovery preview on `/insights` for a chosen `pillar`, `tone`, and `limit`, `carousel-maker-ui` shall call `GET /api/v1/discovery/preview`, render each candidate with its `alreadyCovered` indicator, and offer an action to open any candidate in `/auto` with its repo, pillar, and tone pre-filled.
- **E06-REQ-07 (OKR-6) — Async discovery queue trigger:** WHEN a creator triggers discovery queueing on `/insights`, `carousel-maker-ui` shall call `POST /api/v1/discovery/trigger` (`202 Accepted`), display the count and topics of queued jobs, and provide a direct action to navigate to `/queue`.
- **E06-REQ-08 — Graceful backend degradation on `/insights`:** IF any analytics or discovery request fails, times out, or returns a non-2xx response (including empty GitHub discovery results), THEN `carousel-maker-ui` shall display an actionable inline error or empty state with retry without modifying or discarding locally saved drafts or brand kits (`INV-5`).

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **S1** | Analytics CORS + `avgEngagementByTone` breakdown, `/insights` route/nav & summary dashboard, and safe recommended-pillar pre-fill into `/auto` | E06-REQ-01, E06-REQ-02, E06-REQ-04, E06-REQ-05, E06-REQ-08 | INV-1, INV-4, INV-5 | OKR-6 |
| **S2** | Discovery CORS + `GET /api/v1/discovery/preview` endpoint, candidate preview UI with `alreadyCovered` indicator, `/auto` candidate pre-fill, and `POST /api/v1/discovery/trigger` queue handoff to `/queue` | E06-REQ-01, E06-REQ-03, E06-REQ-06, E06-REQ-07, E06-REQ-08 | INV-1, INV-4, INV-5 | OKR-6 |

## Done when

- `DiscoveryController` and `AnalyticsController` allow browser requests via CORS (`@CrossOrigin(origins = "*")` verified by backend tests).
- `GET /api/v1/analytics/summary` returns `avgEngagementByTone` alongside existing fields with null/blank tones excluded (`INV-1`, `OKR-6`).
- `GET /api/v1/discovery/preview` returns candidate repos with `fullName`, `sourceUrl`, `language`, and `alreadyCovered` without queueing any `Job` (`INV-1`, `OKR-6`).
- `/insights` displays pillar and tone engagement, previews discovery candidates, triggers `POST /api/v1/discovery/trigger` with navigation to `/queue`, and safely pre-fills `/auto` with `recommendedPillar` or a selected candidate repo (`OKR-6`, `INV-5`).
- `node --test`, `npx tsc --noEmit`, `npm run lint`, `npm run build` (in `carousel-maker-ui`), and `./gradlew.bat test` (in `insta-api`) exit `0`.

## Boundaries

- Non-goal: Building a new Instagram Insights scraper or replacing `AnalyticsService` epsilon-greedy recommendation logic.
- Non-goal: Adding a new batch-by-selected-repos POST endpoint (`POST /api/v1/discovery/trigger` stays pillar/tone/limit-based).
- Non-goal: Extra per-repo GitHub API calls during discovery preview (stars/README grounding happens during generation, not preview).
- Non-goal: `auth-service` JWT/RBAC wiring in `insta-api` (parked outside this initiative).
- Touch point: `insta-api` `DiscoveryController.java`, `AnalyticsController.java`, `AnalyticsService.java`, `GitHubDiscoveryService.java` — CORS, `avgEngagementByTone`, and preview-only discovery.
- Touch point: `carousel-maker-ui/src/AppRouter.tsx`, `carousel-maker-ui/src/utils/queueHelpers.ts`, `carousel-maker-ui/src/services/instaApi.ts`, and `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx` — `/insights` route, API client helpers, and safe pre-fill handoff.

## References

- parent — `_bmad-output/initiative-carousel-studio-mvp/initiative-carousel-studio-mvp.md`, section Capabilities
- companion — `carousel-maker-ui/DESIGN.md`
- companion — `_bmad-output/initiative-carousel-studio-mvp/tickets/epic-discovery-analytics-dashboard/api-design-discovery-analytics/api-design-discovery-analytics.md`
- code — `insta-api/src/main/java/com/instaworkflow/api/controller/DiscoveryController.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/controller/AnalyticsController.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/service/AnalyticsService.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/service/GitHubDiscoveryService.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/service/GitHubMetadataService.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/entity/PostInsight.java`
- code — `carousel-maker-ui/src/AppRouter.tsx`
- code — `carousel-maker-ui/src/services/instaApi.ts`
- code — `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx`
- code — `carousel-maker-ui/src/utils/queueHelpers.ts`

## Notes

- Decision: 2026-12-25 — Approved thin as part of `initiative-carousel-studio-mvp`.
- Decision: 2026-12-26 — User selected **Option B**: expand `AnalyticsSummary` with `avgEngagementByTone` and add a preview-only discovery endpoint alongside wildcard CORS and `carousel-maker-ui` integration. Point 3 (auth-service JWT / next initiative) explicitly deferred.
- Decision: 2026-12-26 — Approved Stories 6.1 (`risk: low`) and 6.2 (`risk: medium`) (`refined: true`) and skipped a separate `ux-epic` mockup for `/insights`, reusing existing `carousel-maker-ui/DESIGN.md` tokens (`stat-card`, `inline-banner-error`, `route-nav`).
- Decision: 2026-12-26 — Adopted finalized API contract [`api-design-discovery-analytics.md`](api-design-discovery-analytics/api-design-discovery-analytics.md) (`status: final`): bare JSON array for `GET /api/v1/discovery/preview`, `limit` default `5` (`400` outside `1..10`), `502` on upstream GitHub failure/malformed payload, `503` when `app.github.grounding-enabled=false`, 2-decimal rounding and null/blank exclusion for both `avgEngagementByPillar` and `avgEngagementByTone`, verbatim key casing, unchanged `POST /api/v1/discovery/trigger` fallback, and Markdown-only contract (no `openapi.yaml`).
- Assumption: Route path `/insights` in `AppRouter.tsx` (and `HASH_ROUTE_MAP` in `queueHelpers.ts`) hosts the Discovery & Insights workspace page.
- Decision: 2026-12-26 — Sequencing: `epic-discovery-analytics-dashboard` waits on `epic-job-pipeline-sse-review` (async job submission and `/queue` refresh contract) and `epic-content-calendar-views` (completed `/queue`, `AppRouter.tsx`, and `instaApi.ts` edits to avoid parallel merge collisions). Within Epic 6, Story 2 (`after = [1]`) runs after Story 1 because both share `AppRouter.tsx`, `queueHelpers.ts`, `instaApi.ts`, the `/insights` page, and the `/auto` pre-fill handoff owned by Story 1.
- Decision: 2026-12-26 — Queue trigger action reuses existing `POST /api/v1/discovery/trigger` (`pillar`, `tone`, `limit`) rather than adding a new repo-list POST endpoint.
- Note (code check 2026-12-26): `PostInsight.java` already persists `tone`; `AnalyticsService.DEFAULT_PILLARS` (`Go Bites`, `Rust Systems`, `AI Systems`, `DevOps`) differs from `AutoGeneratorPage.tsx` `PILLAR_SUGGESTIONS`, so `/auto` accepts any free-text `recommendedPillar` via its `<input list="auto-pillar-options">` control.
