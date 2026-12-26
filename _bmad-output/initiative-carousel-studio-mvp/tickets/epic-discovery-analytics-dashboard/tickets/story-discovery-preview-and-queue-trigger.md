---
id: 2
type: story
title: "Discovery preview endpoint, candidates UI, and /queue trigger handoff"
parent: "epic-discovery-analytics-dashboard"
covers: ["E06-REQ-01", "E06-REQ-03", "E06-REQ-06", "E06-REQ-07", "E06-REQ-08"]
okrs: ["OKR-6"]
invariants: ["INV-1", "INV-4", "INV-5"]
context:
  - carousel-maker-ui/DESIGN.md
  - _bmad-output/initiative-carousel-studio-mvp/mockups/carousel-studio-mvp-prototype.html
  - _bmad-output/initiative-carousel-studio-mvp/mockups/insights-e06-prototype.html
  - _bmad-output/initiative-carousel-studio-mvp/tickets/epic-discovery-analytics-dashboard/api-design-discovery-analytics/api-design-discovery-analytics.md
  - insta-api/src/main/java/com/instaworkflow/api/controller/DiscoveryController.java
  - insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java
  - insta-api/src/main/java/com/instaworkflow/api/service/GitHubDiscoveryService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/GitHubMetadataService.java
  - insta-api/src/main/java/com/instaworkflow/api/repository/JobRepository.java
  - insta-api/src/main/resources/application.properties
  - carousel-maker-ui/src/services/instaApi.ts
  - carousel-maker-ui/src/pages/AutoGeneratorPage.tsx
after: [1]
refined: true
hitl: false
risk: medium
---

# Discovery preview endpoint, candidates UI, and /queue trigger handoff

## Description

Completes the discovery loop on `/insights` by letting creators preview trending GitHub repositories without queueing jobs, open any candidate inside `/auto`, or queue discovery asynchronously into `/queue`.

- **Backend discovery contract:** Enables wildcard CORS on `DiscoveryController` and adds preview-only `GET /api/v1/discovery/preview` returning a bare JSON array of `{ fullName, sourceUrl, language, alreadyCovered }` via a dedicated failing GitHub search lookup, leaving `POST /api/v1/discovery/trigger`'s existing silent fallback untouched.
- **Explicit error contract:** Rejects `limit` outside `1..10` with `400 Bad Request`, maps upstream GitHub HTTP/403/429/timeout/malformed-payload failures to `502 Bad Gateway`, and returns `503 Service Unavailable` when `app.github.grounding-enabled=false` using the uniform `{"error": "..."}` envelope.
- **`/insights` discovery UI & handoffs:** Renders candidate controls (`pillar`, `tone`, `limit`), candidate cards with `alreadyCovered` badges, non-destructive `/auto` candidate pre-fill, and `POST /api/v1/discovery/trigger` (`202 Accepted`) reporting queued job count/topics with a direct link to `/queue`.

## Requirements

- **E06-REQ-01 — Discovery CORS enablement:** `DiscoveryController` shall allow cross-origin browser requests (`Access-Control-Allow-Origin: *`) matching `GenerationController`.
- **E06-REQ-03 (OKR-6) — Preview-only candidate array:** WHEN a client sends `GET /api/v1/discovery/preview` with optional `pillar` (default `"Go Bites"`, blank falls back to `"Go Bites"`), `tone` (default `"educational"`), and `limit` (default `5`), `DiscoveryController` shall return HTTP `200 OK` with a bare JSON array of `{ fullName, sourceUrl, language, alreadyCovered }` objects without creating or queueing any generation `Job` or issuing per-repo GitHub API calls.
- **E06-REQ-03 — Coverage & language mapping:** `GET /api/v1/discovery/preview` shall map `pillar` to search language per the API contract (`Rust`, `Python`, `Java`, else `Go`), set `sourceUrl` to `"https://github.com/" + fullName`, and mark `alreadyCovered` via case-insensitive topic match against persisted jobs without omitting already-covered repos.
- **E06-REQ-03 — Invalid `limit` rejection:** IF `limit` is below `1` or above `10`, THEN `DiscoveryController` shall return HTTP `400 Bad Request` with `{"error": "'limit' must be between 1 and 10."}`.
- **E06-REQ-03 — Disabled discovery error:** IF `app.github.grounding-enabled` is `false`, THEN `DiscoveryController` shall return HTTP `503 Service Unavailable` with `{"error": "GitHub discovery is disabled."}`.
- **E06-REQ-03 — Upstream GitHub failure error:** IF upstream GitHub Search fails, times out, returns HTTP `403`/`429`/non-2xx, or returns malformed/missing `items`, THEN `DiscoveryController` shall return HTTP `502 Bad Gateway` with `{"error": "GitHub discovery search failed: ..."}`.
- **E06-REQ-06 (OKR-6) — Discovery preview UI:** WHEN a creator runs discovery preview on `/insights` for chosen `pillar`, `tone`, and `limit`, `carousel-maker-ui` shall call `GET /api/v1/discovery/preview` and render each candidate with its `alreadyCovered` badge.
- **E06-REQ-06 (OKR-6) — Candidate `/auto` handoff:** WHEN a creator selects a previewed candidate on `/insights`, `carousel-maker-ui` shall navigate to `/auto` with `fullName`, `pillar`, and `tone` pre-filled without discarding existing slide JSON or unsaved drafts.
- **E06-REQ-07 (OKR-6) — Async discovery trigger & `/queue` link:** WHEN a creator triggers discovery queueing on `/insights`, `carousel-maker-ui` shall call `POST /api/v1/discovery/trigger` (`202 Accepted`), display the queued job count and topics, and provide a direct navigation control to `/queue`.
- **E06-REQ-08 — Zero-match empty state:** IF `GET /api/v1/discovery/preview` returns `200 []`, THEN `/insights` shall render a zero-match empty state distinct from error states.
- **E06-REQ-08 — Graceful degradation on discovery failure:** IF preview or trigger fails, times out, or returns `400`/`502`/`503`, THEN `/insights` shall render an inline error banner with a retry button without modifying locally saved drafts or brand kits.
- **INV-4 — Server-side GitHub token boundary:** `insta-api` shall keep `GITHUB_TOKEN` server-side only and omit credentials from preview/trigger responses and browser storage.

## Invariants & Boundaries

- Binding invariants: `INV-1` (backwards-compatible `POST /api/v1/discovery/trigger` behavior and silent fallback), `INV-4` (`GITHUB_TOKEN` stays server-side in `insta-api`; no secrets in browser), `INV-5` (graceful backend degradation preserving local drafts/brand kits).
- Must not change: `GitHubMetadataService.searchTrendingRepos(...)` fallback behavior used by `POST /api/v1/discovery/trigger` and scheduled discovery; no new batch-by-selected-repos POST endpoint is added.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E06-REQ-01 | `OPTIONS /api/v1/discovery/preview` with `Origin: http://localhost:3000` | Response includes `Access-Control-Allow-Origin: *` | `./gradlew.bat test` (MockMvc) |
| E06-REQ-03 | `GET /api/v1/discovery/preview?pillar=Rust%20Systems&limit=3` (1 repo exists in `JobRepository`) | `200` bare array with `fullName`, `sourceUrl`, `language: "Rust"`, `alreadyCovered: true/false`; zero generation `Job` rows created | `./gradlew.bat test` |
| E06-REQ-03 | `GET /api/v1/discovery/preview?limit=0` and `?limit=11` | `400` with `{"error": "'limit' must be between 1 and 10."}` | `./gradlew.bat test` |
| E06-REQ-03 | Mocked GitHub 429/timeout/malformed JSON; `grounding-enabled=false`; `items: []` | `502` with `error`; `503` with `error`; `200 []` | `./gradlew.bat test` |
| E06-REQ-03 (regression) | `POST /api/v1/discovery/trigger` with mocked GitHub failure | Returns `202 []` (existing silent fallback preserved) | `./gradlew.bat test` |
| E06-REQ-06 / E06-REQ-07 | Frontend validator & handoff tests for preview array, `400`/`502`/`503` error extraction, and trigger `202` list | Valid candidates render with `alreadyCovered`; `/auto` receives repo/pillar/tone without wiping slide JSON; trigger shows count/topics and `/queue` link | `node --test` + browser check |
| E06-REQ-08 | `200 []`, `502`, `503`, or unreachable backend on `/insights` | Empty state vs inline error + retry render distinctly; drafts and brand kits intact | Browser check |
| INV-4 | Inspect preview/trigger JSON responses, browser network requests, and storage | `GITHUB_TOKEN` never leaves `insta-api`; no secrets or invented auth flow in UI | Diff review + browser network/storage check |

Verify: Run `./gradlew.bat test` in `insta-api` and `node --test`, `npx tsc --noEmit`, `npm run lint`, and `npm run build` in `carousel-maker-ui`; in `/insights`, run preview for a pillar, inspect `alreadyCovered` badges, open a candidate in `/auto` with unsaved JSON intact, trigger discovery queueing, verify `202 Accepted` queued topics display, and follow the `/queue` link.

## References

- parent — `_bmad-output/initiative-carousel-studio-mvp/tickets/epic-discovery-analytics-dashboard/epic-discovery-analytics-dashboard.md`, section Requirements
- contract — `_bmad-output/initiative-carousel-studio-mvp/tickets/epic-discovery-analytics-dashboard/api-design-discovery-analytics/api-design-discovery-analytics.md`, section Resources, endpoints and events
- contract — `_bmad-output/initiative-carousel-studio-mvp/tickets/epic-discovery-analytics-dashboard/api-design-discovery-analytics/api-design-discovery-analytics.md`, section Errors and edge cases
- design — `carousel-maker-ui/DESIGN.md`, section Colors
- design — `carousel-maker-ui/DESIGN.md`, section Components
- design — `_bmad-output/initiative-carousel-studio-mvp/mockups/carousel-studio-mvp-prototype.html` (`E06` Insights surface)
- design — `_bmad-output/initiative-carousel-studio-mvp/mockups/insights-e06-prototype.html`
- code — `insta-api/src/main/java/com/instaworkflow/api/controller/DiscoveryController.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/service/GitHubDiscoveryService.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/service/GitHubMetadataService.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/repository/JobRepository.java`
- code — `carousel-maker-ui/src/services/instaApi.ts`
- code — `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx`

## Notes

- Risk rationale: `medium` — introduces a new external HTTP integration error path (`502`/`503`) and triggers async job queueing into `insta-api` while preserving `POST /api/v1/discovery/trigger`'s existing fallback contract.
- Note: Preview `minStars = 500`, 14-day recency window, `limit` range `1..10` (default `5`), and `400`/`502`/`503` error envelopes are settled by `api-design-discovery-analytics.md` (`status: final`) and mirrored in the E06 mockups (`carousel-studio-mvp-prototype.html`, `insights-e06-prototype.html`).
