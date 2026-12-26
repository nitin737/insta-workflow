---
type: story-result
parent: "epic-discovery-analytics-dashboard"
ticket: "story-analytics-summary-insights-dashboard"
status: built
interactive: false
review: none
baseline_revision: "3a5daeaf6d7e0aa2db5a8ad22942e8636fa79034"
branch: "feat/epic-6-discovery-analytics-dashboard"
commit: "3c528ebdf517133a8a9d651c2cb29d54576699c3"
---

# Story 6.1 Result — Analytics summary tone breakdown, `/insights` dashboard, and `/auto` pillar handoff

## Summary

Implemented Story 6.1 end-to-end across `insta-api` and `carousel-maker-ui`:
- Enabled wildcard CORS (`@CrossOrigin(origins = "*")`) on `AnalyticsController`, matching `GenerationController`.
- Extended `AnalyticsService.AnalyticsSummary` additively with `avgEngagementByTone`, tightened both `avgEngagementByPillar` and `avgEngagementByTone` to exclude `null`/blank (`isBlank()`) keys, preserved persisted key casing verbatim, rounded both map averages to 2 decimal places (`Math.round(avg * 100.0) / 100.0`), and kept `totalSamples` counting all `PostInsight` rows. Left `recommendNextPillar` 80/20 epsilon-greedy logic, `POST /api/v1/analytics/insights`, and `DiscoveryController` untouched.
- Added `/insights` and `/insights/` hash-route normalization, registered the `/insights` route and `Insights` nav link in `AppRouter.tsx`, implemented strict `AnalyticsSummary` validation and `fetchAnalyticsSummary()` in `instaApi.ts`, created shared pure helpers in `src/utils/insightsHelpers.ts` (reusable by Story 6.2 for `{ repoUrl, pillar, tone }`), built `InsightsPage.tsx` + `src/styles/insights.css` using `DESIGN.md` tokens, and wired non-destructive React Router `location.state` handoff into `AutoGeneratorPage.tsx`.
- Added backend Spring Boot + MockMvc tests (`AnalyticsSummaryTests.java`) and frontend `node --test` unit tests (`tests/insights.test.ts`).

## Changed Files (committed in `3c528ebdf517133a8a9d651c2cb29d54576699c3`)

### Backend (`insta-api/`)
- `insta-api/src/main/java/com/instaworkflow/api/controller/AnalyticsController.java` — Added `@CrossOrigin(origins = "*")`.
- `insta-api/src/main/java/com/instaworkflow/api/service/AnalyticsService.java` — Extended `AnalyticsSummary` record with `avgEngagementByTone`; added `averageEngagementBy(...)` and `roundTwoDecimals(...)` helpers excluding null/blank keys while preserving verbatim casing and counting all rows in `totalSamples`.
- `insta-api/src/test/java/com/instaworkflow/api/AnalyticsSummaryTests.java` — New test suite covering `OPTIONS` CORS preflight (via `WebApplicationContext` MockMvc), `GET` CORS header, seeded null/blank/mixed-case/rounding behavior, `totalSamples` count, and empty-table response.

### Frontend (`carousel-maker-ui/`)
- `carousel-maker-ui/src/utils/queueHelpers.ts` — Added ONLY the 2-line `/insights` and `/insights/` entries in `HASH_ROUTE_MAP` (unrelated pre-existing Epic 5 hunks in the working tree were left unstaged).
- `carousel-maker-ui/src/utils/insightsHelpers.ts` — New pure helper module: `buildAutoHandoffState`, `parseAutoHandoffState`, `applyAutoHandoffToFields`, `formatAutoHandoffNotice`, `buildBreakdownRows`, `getTopBreakdownEntry`, `computeBreakdownMean`, `clampRingPercent`, `formatEngagementScore`, `formatScoreDelta`.
- `carousel-maker-ui/src/services/instaApi.ts` — Added `AnalyticsSummary` interface, `validateEngagementMap`, `validateAnalyticsSummary`, and `fetchAnalyticsSummary()` reusing `requestInstaApiJson`, timeout, `AbortSignal`, and `InstaApiError`.
- `carousel-maker-ui/src/AppRouter.tsx` — Imported `InsightsPage`, added `Insights` `NavLink`, and registered `/insights` `<Route>`.
- `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx` — Reads typed handoff from `location.state`, applies only defined non-blank `repoUrl`/`pillar`/`tone` fields without touching `jsonInput`, `data`, `activeDraftId`, `activeBrandKitId`, `handle`, `headerTheme`, `aspectRatio`, or `customFileName`, guards per `location.key`, persists applied fields to `AUTO_STORAGE_KEYS`, shows a non-blocking status notice, and clears router state via `navigate(location.pathname, { replace: true, state: null })`.
- `carousel-maker-ui/src/pages/InsightsPage.tsx` — New `/insights` dashboard with header (`GO+AI`, `Discovery & Insights`, `E06 · /insights`, live API status dot, `Refresh`, `Use Recommended →`), Hero Command Deck (80/20 Bandit spotlight card + `Total Samples`, `Top Pillar Avg`, `Top Tone Avg` KPI cards), Engagement Breakdowns (`Bars` / `Radial` accessible segmented toggle, click-to-handoff rows), shimmer loading skeleton, zero-sample empty state, per-panel null/blank empty notes, inline `INV-5` error banner with `Retry`, and `data-slot="discovery-radar"` mount section directly below Breakdowns for Story 6.2.
- `carousel-maker-ui/src/styles/insights.css` — New stylesheet implementing `DESIGN.md` Go-AI Tech Neon tokens and reusing `queueShimmer` keyframes with responsive desktop/mobile (`<=740px`) breakpoints and `prefers-reduced-motion` support.
- `carousel-maker-ui/src/main.tsx` — Imported `./styles/insights.css`.
- `carousel-maker-ui/tests/insights.test.ts` — New `node --test` suite covering `validateAnalyticsSummary`, `fetchAnalyticsSummary` (200/500/network), `normalizeHashRoutePath` (`/insights`), non-destructive `/auto` handoff helpers, and breakdown sorting/mean/formatting helpers.

## Acceptance Criteria & Invariant Proof Table

| ID | Criterion | Evidence / Implementation | Verification Result |
| --- | --- | --- | --- |
| E06-REQ-01 | `AnalyticsController` allows `Access-Control-Allow-Origin: *` | `@CrossOrigin(origins = "*")` on `AnalyticsController` | PASS — `AnalyticsSummaryTests.optionsPreflightOnSummaryAllowsWildcardCors` (`webAppContextSetup` MockMvc `OPTIONS` with `Origin: http://localhost:3000` returns `200` and `Access-Control-Allow-Origin: *`) and `GET` check |
| E06-REQ-02 | Additive `avgEngagementByTone`, null/blank exclusion for both maps, verbatim key casing, 2-decimal rounding, `totalSamples` counts all rows | `AnalyticsService.AnalyticsSummary` + `averageEngagementBy` + `roundTwoDecimals` | PASS — `AnalyticsSummaryTests.summaryExcludesNullAndBlankKeysPreservesCasingRoundsAndCountsAllRows` (8 total rows incl. null/blank; `"Go Bites"`=`10.33`, `"go bites"`=`15.67`, `"Rust Systems"`=`12.13`; `"educational"`=`10.0`, `"Educational"`=`11.0`, `"deep-dive"`=`15.0`) |
| E06-REQ-02 | Empty `post_insights` returns `totalSamples: 0`, `{}`, `{}`, non-blank `recommendedPillar` | `AnalyticsService.getSummary()` | PASS — `AnalyticsSummaryTests.summaryOnEmptyTableReturnsZeroEmptyMapsAndDefaultRecommendation` |
| E06-REQ-04 | `/insights` fetches `GET /api/v1/analytics/summary`, renders `totalSamples`, pillar/tone breakdowns, `recommendedPillar`, manual refresh, skeleton loading, zero-sample empty state | `InsightsPage.tsx`, `insights.css`, `instaApi.ts` | PASS — `tests/insights.test.ts` (`validateAnalyticsSummary` & `fetchAnalyticsSummary`), `tsc --noEmit`, `oxlint`, `vite build` |
| E06-REQ-05 | Non-destructive `/insights` → `/auto` handoff preserves slide JSON, unsaved drafts, and Brand Kits | `buildAutoHandoffState` / `applyAutoHandoffToFields` + `AutoGeneratorPage.tsx` `location.state` effect + `navigate(..., { replace: true, state: null })` | PASS — `tests/insights.test.ts` (`pillar`-only, `{ repoUrl, pillar, tone }`, blank/whitespace ignored, existing fields untouched) |
| E06-REQ-08 | Inline error banner with `Retry` preserving local drafts and Brand Kits on failure/timeout/non-2xx/malformed payload | `InsightsPage.tsx` `.insights-error-banner` (`role="alert"`) + `InstaApiError` handling in `instaApi.ts` | PASS — `tests/insights.test.ts` (`INVALID_RESPONSE`, `HTTP 500`, `NETWORK`) |
| INV-1 | Backwards-compatible existing routes and `AnalyticsSummary` fields | Existing `totalSamples`, `avgEngagementByPillar`, `recommendedPillar` names/types preserved; `recommendNextPillar`, `POST /insights`, and `DiscoveryController` unchanged; `/`, `/auto`, `/queue` intact | PASS — all 60 backend tests (incl. `PipelineFeatureTests`) and 157 frontend tests pass |
| INV-4 | Zero Meta, Cloudinary, Gemini, or GitHub secrets and no auth/login prompts in `/insights` | Audited `InsightsPage.tsx`, `insightsHelpers.ts`, `insights.css` with case-insensitive keyword scan | PASS — zero hits |
| INV-5 | Graceful degradation preserves locally saved drafts and Brand Kits | `InsightsPage.tsx` never writes to draft/Brand Kit stores; error banner explicitly reassures user | PASS — code review + unit tests |

## Verification Outputs

### Backend (`insta-api/`)
- Command: `.\gradlew.bat test`
  - Sandboxed first attempt: exit `1` — `FileNotFoundException: C:\Users\nitin\scoop\apps\gradle\current\.gradle\wrapper\dists\gradle-9.3.1-bin\...\gradle-9.3.1-bin.zip.lck (Access is denied)`.
  - Unsandboxed run (first pass): exit `1` — `AnalyticsSummaryTests.optionsPreflightOnSummaryAllowsWildcardCors` failed with `ServletException: No adapter for handler [PreFlightHttpRequestHandler]` because `MockMvcBuilders.standaloneSetup` omits `HttpRequestHandlerAdapter`; 59/60 passed.
  - Fixed `AnalyticsSummaryTests` to use `MockMvcBuilders.webAppContextSetup(webApplicationContext).build()`.
  - Unsandboxed run (final): **`GRADLE_EXIT=0`**, `BUILD SUCCESSFUL in 1m 8s`.
  - JUnit suite totals from `insta-api/build/test-results/test/TEST-*.xml`:
    - `AnalyticsSummaryTests`: 3 passed, 0 failed, 0 skipped
    - `GenerationCalendarRangeTests`: 4 passed, 0 failed, 0 skipped
    - `GenerationPublishEndpointsTests`: 9 passed, 0 failed, 0 skipped
    - `GenerationUploadEndpointTests`: 12 passed, 0 failed, 0 skipped
    - `InstaApiApplicationTests`: 1 passed, 0 failed, 0 skipped
    - `InstagramPublisherServiceTests`: 19 passed, 0 failed, 0 skipped
    - `PipelineFeatureTests`: 7 passed, 0 failed, 0 skipped
    - `PublishingAndUploadBoundaryE2eTests`: 5 passed, 0 failed, 0 skipped
    - **Total: 60 tests, 0 failures, 0 skipped**

### Frontend (`carousel-maker-ui/`)
- `node --test tests/*.test.ts` — **`TEST_EXIT=0`** (157 tests, 43 suites, 157 pass, 0 fail, 688.87ms)
- `npx tsc --noEmit` — **`TSC_EXIT=0`**
- `npm run lint` (`oxlint`) — **`LINT_EXIT=0`** (`Found 0 warnings and 0 errors. Finished in 68ms on 60 files with 91 rules using 14 threads.`)
- `npm run build` (`vite build`) — **`BUILD_EXIT=0`** (`✓ 421 modules transformed`, built in `651ms`; `dist/assets/index-BrMSIzsK.js 652.81 kB`)

## Concerns & Incidental Findings

1. **Pre-existing / concurrent Epic 5 dirty files in working tree:** Before and during execution, the shared working tree contained unstaged/untracked Epic 5 edits (`carousel-maker-ui/src/components/QueueCalendarViews.tsx`, `carousel-maker-ui/src/pages/QueuePage.tsx`, `carousel-maker-ui/src/styles/queue.css`, `carousel-maker-ui/src/utils/queueHelpers.ts` [two calendar helper functions], `carousel-maker-ui/tests/calendarQueue.test.ts`, `docs/specs/automation_spec.md`, and 3 Epic 5 result markdown files) plus the 3 BMAD tracking files mentioned in the task prompt (`_bmad-output/initiative-carousel-studio-mvp/.memlog.md`, `initiative-carousel-studio-mvp.md`, `epic-discovery-analytics-dashboard/.memlog.md`). None were modified or staged. In `carousel-maker-ui/src/utils/queueHelpers.ts`, only the 2-line `HASH_ROUTE_MAP` hunk was staged via `git apply --cached`.
2. **Untracked result files:** This result file (`story-analytics-summary-insights-dashboard-result.md`) was written after commit `3c528eb` so its frontmatter records the exact code commit SHA; it is not committed inside `3c528eb`.
3. **Browser smoke test not executed in headless subagent:** Live browser verification of `/insights` against a running `insta-api` instance (confirming rendered metric cards, refresh, `/auto` handoff with unsaved JSON, and simulated unreachable API) was not run in this environment; all logic, contracts, CORS headers, type checks, lint, and production build passed cleanly.
4. **`vite build` chunk size warning (pre-existing):** `dist/assets/index-BrMSIzsK.js` exceeds 500 kB (652.81 kB minified / 189.77 kB gzip); unrelated to Story 6.1.
5. **Spec sync deferred to Story 6.2:** Per scope instructions, `docs/specs/automation_spec.md` was not modified in Story 6.1.
