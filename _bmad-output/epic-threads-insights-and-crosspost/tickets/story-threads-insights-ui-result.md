---
title: "Threads Insights UI (/insights)"
ticket: 1
status: done
interactive: true
review: medium
baseline_revision: "0835cdc438d0cf1ed770add6d5c42b4a39aba7e2"
covers: ["REQ-01", "REQ-02", "REQ-03"]
okrs: ["OKR-1"]
invariants: ["INV-1", "INV-5"]
---

# Story 1 Result — Threads Insights UI (/insights)

## Changes Made
- `carousel-maker-ui/src/services/instaApi.ts`: Added `AnalyticsPlatform` (`'INSTAGRAM' | 'THREADS' | 'ALL'`), shared `appendAnalyticsScopeParams` (enforcing client-side conflict/mismatch validation matching `AnalyticsService.resolvePlatformFilter` and omitting unset params to preserve unscoped defaults), extended `FetchAnalyticsSummaryOptions`, `FetchAnalyticsPostsOptions`, `FetchAnalyticsTrendsOptions`, and `AnalyticsPostRow` with optional `platform`, `threadsAccountId`, and `threadsMediaId`, and validated `platform` in `validateAnalyticsPostRow`.
- `carousel-maker-ui/src/utils/insightsHelpers.ts`: Extended `ANALYTICS_MEDIA_FORMAT_OPTIONS` with `THREADS_TEXT`, added `THREADS` and `THREADS_TEXT` to `formatMediaFormatLabel`, and added `platform` and `threadsMediaId` to `AnalyticsPostFilterItem` and search matching.
- `carousel-maker-ui/src/components/insights/InsightsFormatBreakdown.tsx`: Added `THREADS_TEXT` and `THREADS` to `FORMAT_ORDER`.
- `carousel-maker-ui/src/components/insights/InsightsPostExplorer.tsx`: Added `threadsAccountsById` and `platformFilter` props, `THREADS` badge (plus `IG` badge on `ALL`), Threads handle and `threadsMediaId` attribution, platform-aware empty copy, `hasTopic` trimmed-topic consistency, and hid `THREADS_TEXT` format option when scoped to `INSTAGRAM`.
- `carousel-maker-ui/src/pages/InsightsPage.tsx`: Added `Instagram` | `Threads` | `All` platform `SegmentedControl`, Threads account filter pills (`THREADS_ACCOUNTS_QUERY_KEY`), clean account filter resets on platform switch and account removal, isolated React Query keys, platform-aware empty state copy, and platform-neutral collect error copy.
- `carousel-maker-ui/tests/insights.test.ts`: Added unit tests for `platform`/`threadsAccountId` serialization, conflicting-combo `VALIDATION` rejection before fetch, `validateAnalyticsPostList` Threads parsing/rejection, search matching on `threadsMediaId`/`platform`, and `formatMediaFormatLabel` for `THREADS`/`THREADS_TEXT`.

## Rulings
- `Ruling: Kept THREADS_TEXT (not THREADS) in ANALYTICS_MEDIA_FORMAT_OPTIONS while supporting both THREADS and THREADS_TEXT in formatMediaFormatLabel and FORMAT_ORDER - AnalyticsService.getPostMetrics emits job.mediaFormat (THREADS_TEXT) and rejects mediaFormat=THREADS with HTTP 400, whereas getSummary buckets formatMetrics under THREADS - Cost if wrong: none functionally; ticket REQ-03 wording can be amended if desired.`

## Verification
- `npm test` (`carousel-maker-ui`): exit 0, **334/334 passed**
- `npm run typecheck`: exit 0
- `npm run lint` (`oxlint --deny-warnings`): exit 0 (0 warnings, 0 errors)
- `npm run build`: exit 0
- **NOT VERIFIED (covered by Story 3):** Live Playwright browser rendering, responsive wrapping at `390×844` and `1440×900`, AA contrast, and focus traps on `/insights`.

## Review
- Independent medium-depth two-pass review (`research` subagent `3d7c5a0d-2804-43f4-9ea1-0d44d7faffb4`) returned `NEEDS FIXES` (0 BLOCKER/HIGH, 1 MEDIUM contract wording mismatch recorded as Ruling above, 1 LOW IG-only empty/collect copy gap, 2 minor nits).
- Fixed all authorized findings in one pass: platform-neutral collect error copy, platform-aware `insights-empty-desc`, consistent `hasTopic` check across `InsightsPostExplorer`, and hiding `THREADS_TEXT` in format dropdown on `INSTAGRAM`.
- Re-ran full `carousel-maker-ui` suite fresh after edits (`test=0`, `typecheck=0`, `lint=0`, `build=0`).
