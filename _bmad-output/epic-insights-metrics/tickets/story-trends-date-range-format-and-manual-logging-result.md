---
title: "Trends, date-range filter, format split, and manual logging"
ticket: "3"
status: built
interactive: true
review: "medium"
baseline_revision: "1434739dbc6c8bc38244d96d59776d39b1dc6d4b"
---

# Story 3 Result — Trends, date-range filter, format split, and manual logging

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| REQ-11 | `AnalyticsService.java` (`getSummary` windowing), `AnalyticsController.java` (`from`/`to`/`tz` on `/summary`, `/posts`, `/trends`), `insightsHelpers.ts` (`computeInsightsDateWindow`), `InsightsPage.tsx` (`7d`/`30d`/`90d`/`All` `SegmentedControl`) | `AnalyticsSummaryTests.summarySupportsDateWindowAndFormatMetricsWithUnknownBucket` + `insights.test.ts` (`computeInsightsDateWindow`) | PASS — 16/16 Java tests & 323/323 UI tests pass; `[from, to)` honored in `tz`; invalid/inverted bounds return `400 {"error":...}`. |
| REQ-12 | `AnalyticsService.java` (`getTrends`, `TrendBucket`, `MAX_TREND_DAYS=366`), `AnalyticsController.java` (`GET /api/v1/analytics/trends`), `instaApi.ts` (`fetchAnalyticsTrends`, `validateTrendBucketList`), `InsightsTrendChart.tsx` | `AnalyticsSummaryTests.trendsEndpointCarriesForwardLatestSnapshotPerPostWithoutDoubleCounting` + `insights.test.ts` (`fetchAnalyticsTrends` incl. default `tz` forwarding) | PASS — same-day newer snapshot replaces older; day 2 carries day 1 forward with `postCount=1`; `> 366d` returns `400`. Live hover/focus SVG check: `NOT VERIFIED`. |
| REQ-13 | `AnalyticsService.java` (`formatMetrics`, `loadJobsById`), `instaApi.ts` (`formatMetrics`), `InsightsFormatBreakdown.tsx` | `AnalyticsSummaryTests.summarySupportsDateWindowAndFormatMetricsWithUnknownBucket` | PASS — `CAROUSEL`, `REEL`, and orphaned `UNKNOWN` grouped accurately with `postCount` and averages. |
| REQ-14 | `instaApi.ts` (`recordManualPostInsight`), `insightsHelpers.ts` (`buildManualInsightPayload`), `LogInsightModal.tsx`, `InsightsPage.tsx` | `insights.test.ts` (missing pillar, negative number, `views -> impressions` mapping, `400` error surfacing) | PASS — `tsc --noEmit` exit 0, `oxlint --deny-warnings` 0 warnings/0 errors, `vite build` exit 0 (800ms). Live modal submit flow: `NOT VERIFIED`. |
| REQ-15 | `docs/specs/automation_spec.md` (`GET /api/v1/analytics/trends`, `formatMetrics`, `from`/`to`/`tz` on `/summary`, **Log Insight** modal) | Manual diff check | PASS — spec synced cleanly. |
| INV-1 | `AnalyticsService.java` (`getTrends` running latest per post, `formatMetrics` over `latestRows`) | `AnalyticsSummaryTests` | PASS — zero double-counting. |
| INV-2 | `AnalyticsService.java` (`AnalyticsSummary` additive `formatMetrics`), `instaApi.ts` | `AnalyticsSummaryTests` + `insights.test.ts` | PASS — legacy fields intact. |
| INV-3 | `AnalyticsService.java`, `LogInsightModal.tsx` (`views -> impressions`) | `AnalyticsSummaryTests` + `insights.test.ts` | PASS — no destructive DB rename. |
| INV-4 | `AnalyticsService.java` (`computeEngagementScore`) | `AnalyticsSummaryTests` | PASS — weighted score unchanged. |
| INV-5 | `InsightsTrendChart.tsx`, `InsightsFormatBreakdown.tsx`, `LogInsightModal.tsx`, `insights.css` | `oxlint --deny-warnings` + `vite build` | PASS — `DESIGN.md` tokens & Mantine `Modal`. |
| INV-6 | `AnalyticsController.java`, `AnalyticsService.java` | `AnalyticsSummaryTests` | PASS — account scoping & `400` validation verified. |

## Review

- **Level:** `medium` (fresh independent `research` subagent two-pass review, session model fallback; `Reviewer target` unspecified).
- **Verdict:** 6 actionable findings — all fixed and re-verified fresh:
  1. `[Medium]` `LogInsightModal` resets `instagramMediaId` and `instagramAccountId` explicitly when switching/clearing the linked job.
  2. `[Medium]` `LogInsightModal` defaults `tone` to `''` (Unspecified) so linked jobs inherit their real tone instead of being overwritten with `'educational'`.
  3. `[Medium]` `docs/specs/automation_spec.md` updated to document the `/insights` **Log Insight** modal (`REQ-15`).
  4. `[Low]` `InsightsTrendChart` displays `"Last 30 days (default)"` when `All` is selected instead of misleading `"All time"`.
  5. `[Low]` `fetchAnalyticsTrends` always forwards `tz` even when `from`/`to` are omitted (with added unit test).
  6. `[Low]` `LogInsightModal` syncs `instagramAccountId` to `defaultAccountId` on reopen when unlinked and clears deleted accounts.
- **Unverified items:** Live browser testing of `7d`/`30d`/`90d`/`All` transitions, SVG chart hover/focus readout, and **Log Insight** modal submit against running `insta-api` + DB marked `NOT VERIFIED`.
