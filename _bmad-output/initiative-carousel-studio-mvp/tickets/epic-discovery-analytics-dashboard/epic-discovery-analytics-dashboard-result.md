---
type: epic-result
parent: "epic-discovery-analytics-dashboard"
status: done
interactive: false
review: medium
baseline_revision: "3a5daeaf6d7e0aa2db5a8ad22942e8636fa79034"
integration_branch: "feat/epic-6-discovery-analytics-dashboard"
---

# Epic 6 Result — Topic discovery and performance analytics dashboard

## Item Status

| Ref | Ticket | Status | Commit | Result File | Notes |
| --- | --- | --- | --- | --- | --- |
| 6.1 | `story-analytics-summary-insights-dashboard.md` | built | `3c528eb` | `tickets/story-analytics-summary-insights-dashboard-result.md` | Analytics CORS + `avgEngagementByTone`, `/insights` dashboard, safe `/auto` pillar handoff |
| 6.2 | `story-discovery-preview-and-queue-trigger.md` | built | `1aaf18c` | `tickets/story-discovery-preview-and-queue-trigger-result.md` | `after: [1]` — Discovery CORS + `GET /api/v1/discovery/preview` (`400`/`502`/`503`), candidates UI, `/auto` repo handoff, `/queue` trigger, `automation_spec.md` sync |
| Review fixes | Medium independent review follow-up | built | `622522e` | — | Fixed 1 Medium + 4 Low frontend review findings + 2 test-gap additions |

## Verification Summary

- **`insta-api`:** `.\gradlew.bat test` -> exit `0` (**71/71** tests pass, 0 failures, 0 errors, 0 skipped; includes `AnalyticsSummaryTests` and 11 `DiscoveryPreviewTests`). Run after `1aaf18c`; no backend files changed in `622522e`.
- **`carousel-maker-ui`:**
  - `node --test tests/*.test.ts` -> exit `0` (**166/166** pass across 47 suites)
  - `npx tsc --noEmit` -> exit `0`
  - `npm run lint` (`oxlint`) -> exit `0` (0 warnings, 0 errors on 61 files)
  - `npm run build` (`vite build`) -> exit `0` (pre-existing >500 kB chunk warning: 668.09 kB)
- **Live browser / Docker Compose stack smoke check (2026-12-26):** **Verified** end-to-end against rebuilt `carousel-maker-ui` (`http://localhost:3000`) and recreated `insta-api` (`http://localhost:8081`, `INSTAGRAM_DRY_RUN=true`) with 0 console warnings/errors: `OPTIONS` CORS (`Access-Control-Allow-Origin: *`), `GET /api/v1/analytics/summary` (`200`), empty state + bandit recommendation, `GET /api/v1/discovery/preview` (`200`, `alreadyCovered` badges), `Open in /auto` non-destructive handoff, `390×844` layout (`overflow: false`, `.insights-endpoint-bar` wrap fix verified with `barClips: false`), and `Queue Batch (202)` (`POST /api/v1/discovery/trigger?pillar=Rust+Systems&tone=educational&limit=1 => 202`, queued `anomalyco/opencode`, navigated via `View in /queue` with refreshed total `19`).

## Verification & AC Proof

| Criterion / ID | Proof | Status |
| --- | --- | --- |
| `E06-REQ-01` (CORS on `AnalyticsController` & `DiscoveryController`) | `@CrossOrigin(origins = "*")` verified via MockMvc `OPTIONS` preflight (`Origin: http://localhost:3000` -> `Access-Control-Allow-Origin: *`) in `AnalyticsSummaryTests` and `DiscoveryPreviewTests` | PASS |
| `E06-REQ-02` (`avgEngagementByTone`, null/blank exclusion, verbatim casing, 2-decimal rounding, `totalSamples`) | `AnalyticsService.averageEngagementBy` + `AnalyticsSummaryTests` (valid/null/`"   "` rows + empty table) | PASS |
| `E06-REQ-03` (`GET /api/v1/discovery/preview` bare array, language map, `alreadyCovered`, `400`/`502`/`503`, zero queued jobs) | `DiscoveryController` + `GitHubDiscoveryService.previewCandidates` + `GitHubMetadataService.searchTrendingReposOrThrow` + 11 `DiscoveryPreviewTests` (including trigger `202 []` regression) | PASS |
| `E06-REQ-04` (`/insights` dashboard, refresh, skeleton loading, empty state) | `InsightsPage.tsx` + `insights.css` + `instaApi.ts` + `tests/insights.test.ts` (`validateAnalyticsSummary`, `TIMEOUT`, `INVALID_RESPONSE`); live Playwright check (2026-12-26) at `1440×900` and `390×844` (`overflow: false`, `barClips: false`, 0 console errors) | PASS (live browser verified) |
| `E06-REQ-05` (Recommended pillar handoff to `/auto`, non-destructive) | `insightsHelpers.ts` + `AutoGeneratorPage.tsx` (`location.state` applied to defined non-blank fields, cleared via `replace: true`) + `buildToneSelectOptions` fix (`622522e`) + `tests/insights.test.ts`; live Playwright check (2026-12-26) verified `/auto` handoff banner & non-destructive pre-fill | PASS (live browser verified) |
| `E06-REQ-06` (Discovery preview UI + candidate `/auto` handoff) | `InsightsPage.tsx` Discovery Radar card + `isSafeExternalHttpUrl` + `tests/discovery.test.ts`; live Playwright check (2026-12-26) verified `Preview Candidates` (`200`, `0 ready to queue · 5 already covered`) and `Open in /auto` on `avelino/awesome-go` | PASS (live browser verified) |
| `E06-REQ-07` (`POST /api/v1/discovery/trigger` `202`, queued count/topics, `/queue` link) | `InsightsPage.tsx` (`triggerInFlightRef` guard + `['carousel-jobs']` invalidation in `622522e`) + `tests/discovery.test.ts`; live Playwright check (2026-12-26) triggered `Rust Systems` `limit=1` -> `202 Accepted`, displayed `Queued 1 carousel job (202 Accepted)` (`anomalyco/opencode`), and `View in /queue` refreshed `/queue` showing `anomalyco/opencode` (total `19`) | PASS (live dry-run e2e verified) |
| `E06-REQ-08` (Graceful degradation, empty `200 []` vs inline error/retry) | Distinct empty vs `INV-5` inline `.alert-banner` + Retry preserving drafts/brand kits; `400`/`502`/`503`/`NETWORK`/`TIMEOUT`/`INVALID_RESPONSE` unit tests; empty analytics state verified live (2026-12-26) | PASS (empty verified live; error states unit-tested) |
| `INV-1` (Existing routes, API compatibility, trigger fallback) | Existing `/`, `/auto`, `/queue` preserved; `AnalyticsSummary` strictly additive; `searchTrendingRepos` silent `List.of()` fallback preserved (`DiscoveryPreviewTests`) | PASS |
| `INV-2` (Export fidelity) | No export renderer/template files modified | PASS |
| `INV-4` (Credential and tenant boundary) | `GITHUB_TOKEN` omitted from error strings/responses (`DiscoveryPreviewTests`); zero secrets/auth flows in UI | PASS |
| `INV-5` (Graceful backend degradation) | Error states never clear local drafts, slide JSON, or brand kits | PASS |
| `OKR-6` (Discovery & analytics loop surfaced in `carousel-maker-ui`) | Backend endpoints/CORS + `/insights` dashboard + `/auto` & `/queue` handoffs + spec sync in `docs/specs/automation_spec.md` + full live Playwright e2e check (2026-12-26) | PASS (live e2e verified) |
| Done when: `node --test`, `tsc --noEmit`, `lint`, `build`, `.\gradlew.bat test` exit `0` | All 5 checks exit `0` (`166/166` frontend, `71/71` backend) | PASS |

## Review

- **Requested review level:** `medium` (default)
- **Executed review:** Independent two-pass `medium` review across two parallel read-only reviewers against `3a5daeaf6d7e0aa2db5a8ad22942e8636fa79034..1aaf18c` (Backend + `docs/specs/automation_spec.md` + Cross-Boundary Contract; Frontend).
- **Backend + Spec + Contract reviewer:** Clean — **0 verified findings**. Cross-boundary URL, query params, CORS, success shapes, and error envelopes aligned across `insta-api`, `docs/specs/automation_spec.md`, and `carousel-maker-ui/src/services/instaApi.ts`. Checked all assigned and caller files.
- **Frontend reviewer:** **0 Critical, 0 High, 1 Medium, 4 Low** verified findings + 2 test gaps — **all fixed and verified in `622522e`**:
  1. *(Medium)* Custom/synced tones disappeared in `/auto` Tone `<select>` -> extracted `buildToneSelectOptions` in `insightsHelpers.ts`, reused in `AutoGeneratorPage.tsx` and `InsightsPage.tsx`.
  2. *(Low)* Undefined `--rounded-full` CSS variable -> added `--rounded-full: 9999px;` to `index.css`.
  3. *(Low)* `.route-nav-links` lacked mobile wrapping at `390px` -> added `flex-wrap: wrap`, `white-space: nowrap`, and mobile `min-height: 36px` in `auto-generator.css`.
  4. *(Low)* `runTrigger` lacked synchronous `useRef` guard + cache invalidation -> added `triggerInFlightRef` and `queryClient.invalidateQueries({ queryKey: ['carousel-jobs'] })` in `InsightsPage.tsx`.
  5. *(Low)* `aria-describedby="discovery-limit-hint"` targeted the query-string `<code>` and input lacked `min={1} max={10}` -> moved `id` to `.insights-endpoint-meta` and added `min={1} max={10}` (keeping `noValidate`).
  6. *(Test gaps)* Added unit tests for `fetchAnalyticsSummary` `TIMEOUT`/`INVALID_RESPONSE`, `buildToneSelectOptions`, `triggerDiscovery` `400`/`502`/`503`/`NETWORK` errors, and `isSafeExternalHttpUrl` rejection of non-http(s) URLs.

## Rulings

- **Ruling (Epic 5 prerequisite state):** Commit `477f116` (Epic 5) was already landed on `main` (`3a5daea`), so Epic 6 branched cleanly from `main` without blocking on `tickets.py`'s backlog flag for `epic-content-calendar-views`.
- **Ruling (Pre-existing dirty files):** Concurrent/prior Epic 5 dirty files (`QueueCalendarViews.tsx`, `QueuePage.tsx`, `queue.css`, `queueHelpers.ts`, `calendarQueue.test.ts`, the 2 Epic 5 lines in `docs/specs/automation_spec.md`) and 3 BMAD tracking files (`.memlog.md`, `initiative-carousel-studio-mvp.md`) were left untouched and unstaged; only Epic 6 hunks were staged and committed.
- **Ruling (Result file commits):** Result markdown files (`*-result.md`) remain untracked on disk so commit SHAs stay accurate without self-referential amends.
- **Ruling (Candidate `/auto` `repoUrl`):** `Open in /auto →` passes `candidate.sourceUrl` (`https://github.com/<fullName>`) to `/auto`'s `GitHub Repo URL` input while displaying `fullName` on the candidate card, keeping `/auto` immediately usable.

## Friction Notes

- `uv run --no-cache` for `render_skill.py` required `BypassSandbox: true` to fetch `jinja2>=3.1`.
- `git checkout -b` and Gradle lockfile (`C:\Users\nitin\scoop\apps\gradle\current\.gradle`) required `BypassSandbox: true`.
- `tickets.py mark 6.1 in-progress` failed with `WinError 5` on atomic temp-file rename inside the sandbox; status is recorded directly in the Epic 6 parent and story result files.
