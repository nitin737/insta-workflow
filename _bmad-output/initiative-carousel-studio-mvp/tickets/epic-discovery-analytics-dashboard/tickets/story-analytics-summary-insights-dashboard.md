---
id: 1
type: story
title: "Analytics summary tone breakdown, /insights dashboard, and /auto pillar handoff"
parent: "epic-discovery-analytics-dashboard"
covers: ["E06-REQ-01", "E06-REQ-02", "E06-REQ-04", "E06-REQ-05", "E06-REQ-08"]
okrs: ["OKR-6"]
invariants: ["INV-1", "INV-4", "INV-5"]
context:
  - carousel-maker-ui/DESIGN.md
  - _bmad-output/initiative-carousel-studio-mvp/mockups/carousel-studio-mvp-prototype.html
  - _bmad-output/initiative-carousel-studio-mvp/mockups/insights-e06-prototype.html
  - _bmad-output/initiative-carousel-studio-mvp/tickets/epic-discovery-analytics-dashboard/api-design-discovery-analytics/api-design-discovery-analytics.md
  - insta-api/src/main/java/com/instaworkflow/api/controller/AnalyticsController.java
  - insta-api/src/main/java/com/instaworkflow/api/service/AnalyticsService.java
  - insta-api/src/main/java/com/instaworkflow/api/entity/PostInsight.java
  - carousel-maker-ui/src/AppRouter.tsx
  - carousel-maker-ui/src/utils/queueHelpers.ts
  - carousel-maker-ui/src/services/instaApi.ts
  - carousel-maker-ui/src/pages/AutoGeneratorPage.tsx
after: ["epic-job-pipeline-sse-review", "epic-content-calendar-views"]
refined: true
hitl: false
risk: low
---

# Analytics summary tone breakdown, /insights dashboard, and /auto pillar handoff

## Description

Surfaces `insta-api` performance analytics inside a new `/insights` route in `carousel-maker-ui` and connects the recommended pillar back to `/auto` without touching unsaved drafts.

- **Backend analytics contract:** Enables wildcard CORS on `AnalyticsController`, extends `AnalyticsSummary` with `avgEngagementByTone`, rounds pillar and tone averages to 2 decimal places, and excludes null or blank keys while preserving `totalSamples` and existing fields (`INV-1`).
- **`/insights` workspace & navigation:** Registers `/insights` in `AppRouter.tsx` and `HASH_ROUTE_MAP` (`queueHelpers.ts`), adds the `fetchAnalyticsSummary` client helper in `instaApi.ts`, and renders metric summary cards using `DESIGN.md` tokens with refresh, loading, empty, and inline error states.
- **Safe `/auto` handoff:** Navigates from `/insights` to `/auto` with `recommendedPillar` pre-filled in the Pillar field while preserving existing slide JSON, unsaved drafts, and brand kits (`INV-5`).

## Requirements

- **E06-REQ-01 — Analytics CORS enablement:** `AnalyticsController` shall allow cross-origin browser requests (`Access-Control-Allow-Origin: *`) matching `GenerationController`.
- **E06-REQ-02 (OKR-6) — Additive tone breakdown:** `GET /api/v1/analytics/summary` shall return `avgEngagementByTone` alongside `totalSamples`, `avgEngagementByPillar`, and `recommendedPillar`.
- **E06-REQ-02 — Null/blank exclusion:** `GET /api/v1/analytics/summary` shall exclude rows with null or blank `tone` from `avgEngagementByTone` and rows with null or blank `pillar` from `avgEngagementByPillar`.
- **E06-REQ-02 — Precision, casing, and sample count:** `GET /api/v1/analytics/summary` shall preserve persisted pillar and tone key casing verbatim, round each map average to 2 decimal places, and include null/blank rows in `totalSamples`.
- **E06-REQ-04 (OKR-6) — Analytics dashboard & states:** WHEN a creator opens `/insights`, `carousel-maker-ui` shall fetch `GET /api/v1/analytics/summary` and render `totalSamples`, `avgEngagementByPillar`, `avgEngagementByTone`, and `recommendedPillar` with a manual refresh control, skeleton loading state, and zero-sample empty state.
- **E06-REQ-05 (OKR-6) — Non-destructive recommended pillar handoff:** WHEN a creator selects the recommended pillar action on `/insights`, `carousel-maker-ui` shall navigate to `/auto` with `recommendedPillar` populated in the Pillar input without overwriting or clearing existing slide JSON, unsaved drafts, or active brand kits.
- **E06-REQ-08 — Graceful degradation on analytics failure:** IF `GET /api/v1/analytics/summary` fails, times out, or returns a non-2xx or malformed response, THEN `/insights` shall render an inline error banner with a retry button without modifying locally saved drafts or brand kits.
- **INV-4 — No secrets or invented auth in UI:** `carousel-maker-ui` shall store no Meta, Cloudinary, Gemini, or GitHub credentials and add no login/auth prompts while serving `/insights`.

## Invariants & Boundaries

- Binding invariants: `INV-1` (backwards-compatible existing routes and `AnalyticsSummary` fields), `INV-4` (no secrets or auth flows in UI), `INV-5` (graceful backend degradation preserving local drafts/brand kits).
- Must not change: `AnalyticsService.recommendNextPillar` 80/20 epsilon-greedy logic, `POST /api/v1/analytics/insights` schema, or existing `/`, `/auto`, and `/queue` route behaviors.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E06-REQ-01 | `OPTIONS /api/v1/analytics/summary` with `Origin: http://localhost:3000` | Response includes `Access-Control-Allow-Origin: *` | `./gradlew.bat test` (MockMvc) |
| E06-REQ-02 | Seeded `PostInsight` rows including valid, `null`, and `"   "` `tone` and `pillar` values | `avgEngagementByTone` and `avgEngagementByPillar` omit null/blank keys, keep casing verbatim, round to 2 decimals, and `totalSamples` counts every row | `./gradlew.bat test` (unit/service test) |
| E06-REQ-02 | Empty `post_insights` table | Returns `totalSamples: 0`, `avgEngagementByPillar: {}`, `avgEngagementByTone: {}`, and non-blank `recommendedPillar` | `./gradlew.bat test` |
| E06-REQ-04 | Valid and invalid `AnalyticsSummary` payloads | `instaApi` validator accepts extended payload and throws `InstaApiError('INVALID_RESPONSE')` on malformed payload | `node --test` |
| E06-REQ-05 | Navigate `/insights` → `/auto` with `recommendedPillar` while unsaved slide JSON exists | `/auto` Pillar field receives `recommendedPillar`; slide JSON, active draft, and brand kit remain unchanged | `node --test` + browser check |
| E06-REQ-08 | `insta-api` unreachable or HTTP `500` on `/insights` | Inline error banner and retry button render; local drafts and brand kits stay intact | Browser check / unit test |
| INV-4 | Inspect `/insights` API calls, response body, and browser storage | Zero Meta, Cloudinary, Gemini, or GitHub secrets and no invented auth flow | Diff review + browser network/storage check |

Verify: Run `./gradlew.bat test` in `insta-api` and `node --test`, `npx tsc --noEmit`, `npm run lint`, and `npm run build` in `carousel-maker-ui`; open `/insights` against running `insta-api`, confirm metric cards and refresh work, trigger the recommended pillar action into `/auto` with unsaved JSON present, and simulate an unreachable API to confirm inline retry.

## References

- parent — `_bmad-output/initiative-carousel-studio-mvp/tickets/epic-discovery-analytics-dashboard/epic-discovery-analytics-dashboard.md`, section Requirements
- contract — `_bmad-output/initiative-carousel-studio-mvp/tickets/epic-discovery-analytics-dashboard/api-design-discovery-analytics/api-design-discovery-analytics.md`, section Resources, endpoints and events
- contract — `_bmad-output/initiative-carousel-studio-mvp/tickets/epic-discovery-analytics-dashboard/api-design-discovery-analytics/api-design-discovery-analytics.md`, section Errors and edge cases
- design — `carousel-maker-ui/DESIGN.md`, section Colors
- design — `carousel-maker-ui/DESIGN.md`, section Components
- design — `_bmad-output/initiative-carousel-studio-mvp/mockups/carousel-studio-mvp-prototype.html` (`E06` Insights surface)
- design — `_bmad-output/initiative-carousel-studio-mvp/mockups/insights-e06-prototype.html`
- code — `insta-api/src/main/java/com/instaworkflow/api/controller/AnalyticsController.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/service/AnalyticsService.java`
- code — `carousel-maker-ui/src/AppRouter.tsx`
- code — `carousel-maker-ui/src/utils/queueHelpers.ts`
- code — `carousel-maker-ui/src/services/instaApi.ts`
- code — `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx`

## Notes

- Decision: 2026-12-26 — Added interactive `/insights` mockups in `carousel-studio-mvp-prototype.html` (`E06` tab) and standalone `insights-e06-prototype.html`, aligned with `carousel-maker-ui/DESIGN.md` tokens (`stat-card`, `inline-banner-error`, `route-nav`) and `api-design-discovery-analytics.md`.
- Risk rationale: `low` — additive response field and new client route with isolated failure handling and no destructive persistence changes.
