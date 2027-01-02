---
title: "Latest-snapshot KPIs, Collect Now, and metric breakdowns"
ticket: "1"
status: built
interactive: true
review: "medium"
baseline_revision: "40d2df7da050354ad75e4470bba439430a1309f4"
---

# Story 1 Result — Latest-snapshot KPIs, Collect Now, and metric breakdowns

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| REQ-01 | `AnalyticsService.java` (`selectLatestSnapshotsPerPost`, `postDedupeKey`, `isNewerSnapshot`), `V11__add_post_insights_lookup_indexes.sql` | `AnalyticsSummaryTests` (`summaryDeduplicatesLatestSnapshotPerPostWhilePreservingTotalSamples`, `summaryKeepsOrphanManualRowsDistinctAndDeduplicatesByMediaIdFallback`, `selectLatestSnapshotsBreaksEqualTimestampTiesByLargestId`) | PASS — 12/12 tests green; duplicate snapshots collapse to latest (`capturedAt DESC, id DESC`), `mediaId` fallback works, orphan rows stay distinct by `id`. |
| REQ-02 | `AnalyticsService.java` (`getSummary`, `computeTotals`, `computeAverages`, `computeGroupMetrics`, `AnalyticsSummary`, `MetricTotals`, `MetricAverages`, `GroupMetrics`) | `AnalyticsSummaryTests` (`summaryDeduplicatesLatestSnapshotPerPostWhilePreservingTotalSamples`, `summaryOnEmptyTableReturnsZeroEmptyMapsAndDefaultRecommendation`, `summaryScopesMetricsToAccountAndRejectsMalformedAccountUuid`) | PASS — returns `totalSamples` (all rows), `totalPosts`, `lastCollectedAt`, `totals`, `averages`, `pillarMetrics`, `toneMetrics`; empty DB zeros safely; malformed UUID returns `400 {"error":...}`. |
| REQ-03 | `instaApi.ts` (`collectAnalyticsInsights`, `validateCollectionResult`), `InsightsPage.tsx` (`collectMutation`, `btn-insights-collect-now`, status/error banners) | `carousel-maker-ui/tests/insights.test.ts` (happy path `200`, negative count rejection, HTTP `500` error mapping) | PASS — 317/317 UI tests pass, `tsc --noEmit` exit 0, `oxlint --deny-warnings` 0 warnings/0 errors, `vite build` exit 0. Live browser Collect Now click: `NOT VERIFIED` (no running backend/DB session). |
| REQ-04 | `InsightsMetricsStrip.tsx`, `InsightsPage.tsx`, `insights.css` (`.insights-kpi-*`) | `carousel-maker-ui/tests/insights.test.ts` (`validateAnalyticsSummary`, `formatCompactMetric`, `formatCapturedTimestamp`), `npm run build` | PASS — renders Views, Reach, Likes, Comments, Saves, Shares, Weighted Score totals + per-post averages, `totalPosts`/`totalSamples` badge, and `Last collected` (`"Never"` when null). Visual check at `390px`/`1280px`: `NOT VERIFIED`. |
| REQ-05 | `InsightsBreakdownPanel.tsx`, `insightsHelpers.ts` (`buildMetricBreakdownRows`, `formatMetricDelta`, `INSIGHTS_METRIC_OPTIONS`), `InsightsPage.tsx` | `carousel-maker-ui/tests/insights.test.ts` (`buildMetricBreakdownRows` re-ranking, `n=` counts, legacy fallback, `±0.04` zero-rounding guard) | PASS — switching metric re-ranks rows, attaches `postCount`, guards legacy missing data with distinct copy, preserves Discovery sync & `Bars`/`Radial` modes. |
| INV-1 | `AnalyticsService.java` (`selectLatestSnapshotsPerPost`) | `AnalyticsSummaryTests` (all dedupe tests) | PASS — older rows retained in `post_insights`. |
| INV-2 | `AnalyticsService.java`, `instaApi.ts`, `useAutoQueueInsights.ts` | `AnalyticsSummaryTests` + `carousel-maker-ui` `npm test` | PASS — legacy 4 fields preserved; `useAutoQueueInsights.ts` untouched. |
| INV-3 | `AnalyticsService.java`, `InsightsMetricsStrip.tsx` | `AnalyticsSummaryTests` (`$.totals.views`) + `V11` diff | PASS — `views` exposed over `post_insights.impressions`; no destructive migration. |
| INV-4 | `AnalyticsService.java` (`computeEngagementScore` `long` overload) | `AnalyticsSummaryTests` (`totals.engagementScore = 23.0`) | PASS — existing weighted formula unchanged. |
| INV-5 | `InsightsMetricsStrip.tsx`, `InsightsBreakdownPanel.tsx`, `insights.css` | `AnalyticsSummaryTests` + `oxlint --deny-warnings` + `DESIGN.md` token usage | PASS — no raw tokens exposed; `SecretRedactor` unchanged. |
| INV-6 | `AnalyticsService.java`, `AnalyticsController.java` | `AnalyticsSummaryTests.summaryScopesMetricsToAccountAndRejectsMalformedAccountUuid` | PASS — account scoping isolated; bad UUID returns `400`. |
| INV-7 | `V11__add_post_insights_lookup_indexes.sql` | `FlywaySharedDatabaseMigrationTests.migrateSucceedsWhenSharedDatabaseAlreadyHasForeignServiceTables` | PASS — all 11 migrations (including V11) executed on H2 `MODE=PostgreSQL` (`now at version v11`). Note: `migrateSucceedsWhenPreE02TablesAlreadyExist` failed pre-existing on `V10__backfill_post_insight_metadata.sql` (`Column "PILLAR" not found`). |

## Review

- **Level:** `medium` (fresh independent `research` subagent two-pass review, session model fallback; `Reviewer target` unspecified).
- **Verdict:** 5 findings — all fixed and re-verified fresh:
  1. `[Medium]` `topPillar`/`topTone` hero cards now derive from deduplicated `pillarMetrics`/`toneMetrics` when present (fallback to legacy map otherwise) so they never disagree with Breakdown `#1`.
  2. `[Low]` `InsightsBreakdownPanel` distinguishes `metricsMap === undefined` (legacy API) from empty all-blank datasets instead of showing a misleading blank-tag message.
  3. `[Low]` `formatMetricDelta` guards rounded zero values (`±0.04` comments, `±0.004` score) to avoid `"-0 vs avg"` / `"+0 vs avg"`.
  4. `[Low]` `docs/specs/automation_spec.md` updated with additive `/summary` fields, dedupe rule, and `V11__add_post_insights_lookup_indexes.sql`.
  5. `[Verification]` Added `selectLatestSnapshotsBreaksEqualTimestampTiesByLargestId` in `AnalyticsSummaryTests.java`, HTTP `500` mapping check for `collectAnalyticsInsights`, `formatMetricDelta` rounding assertions, `onMutate` banner clear on re-collect, and responsive `repeat(auto-fit, minmax(156px, 1fr))` KPI grid.
- **Unverified items:** Live browser E2E check against running `insta-api` + DB (Collect Now double-click + responsive visual check at `390px`/`1280px`) marked `NOT VERIFIED`.
- **Pre-existing failure (out of scope):** `FlywaySharedDatabaseMigrationTests.migrateSucceedsWhenPreE02TablesAlreadyExist` fails in `V10__backfill_post_insight_metadata.sql` (`Column "PILLAR" not found` on pre-E02 synthetic schema without `pillar`/`tone` columns).
