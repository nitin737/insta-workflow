---
title: "Per-post performance explorer linked to Queue"
ticket: "2"
status: built
interactive: true
review: "medium"
baseline_revision: "01c80a0f2a6923be2c07cf6c1bea1c3b94748500"
---

# Story 2 Result — Per-post performance explorer linked to Queue

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| REQ-06 | `AnalyticsService.java` (`getPostMetrics`, `AnalyticsPostRow`, `DateWindow`, `parseDateWindow`, `filterByDateWindow`, `resolveThumbnailUrl`, `resolvePublishedAt`), `AnalyticsController.java` (`GET /api/v1/analytics/posts`) | `AnalyticsSummaryTests.postsEndpointDeduplicatesJoinsJobMetadataFiltersAndSorts` | PASS — 14/14 tests green; returns deduplicated latest snapshots joined with `jobs` (`topic`, `mediaFormat`, `thumbnailUrl`, `publishedAt`, `views`, metrics, `engagementScore`), filtered & sorted deterministically. |
| REQ-07 | `AnalyticsService.java` (`parseOptionalMediaFormatFilter`, `parsePostSortKey`, `parseSortDirectionAscending`, `parseDateWindow`), `AnalyticsController.java` (handlers) | `AnalyticsSummaryTests.postsEndpointKeepsOrphanedInsightsAndRejectsInvalidParameters` | PASS — orphaned insights (`jobId=null` or deleted) return `200` with null job fields; invalid `sort`/`dir`/`mediaFormat`/`from`/`to`/`tz`/`instagramAccountId` return `400 {"error":...}`. |
| REQ-08 | `instaApi.ts` (`fetchAnalyticsPosts`, `validateAnalyticsPostList`), `insightsHelpers.ts` (`filterAndSortAnalyticsPosts`, `formatMediaFormatLabel`), `InsightsPostExplorer.tsx`, `InsightsPage.tsx`, `insights.css` | `carousel-maker-ui/tests/insights.test.ts` (validator, query builder, single-bound validation, filter/sort, format labels) | PASS — 320/320 UI tests pass, `tsc --noEmit` exit 0, `oxlint --deny-warnings` 0 warnings/0 errors, `vite build` exit 0 (632ms). Live browser rendering: `NOT VERIFIED`. |
| REQ-09 | `InsightsPostExplorer.tsx` (`<Link to="/queue?jobId=...">`, `aria-label="View <title> in Queue"`, deleted-job orphan label) | Read-only check of `QueuePage.tsx:157-329` + `tsc --noEmit` + `vite build` | PASS — valid jobs link to `/queue?jobId=<jobId>`, null `jobId` shows `—`, deleted-job orphans show `Deleted`. Live click-through: `NOT VERIFIED`. |
| REQ-10 | `docs/specs/automation_spec.md` (`GET /api/v1/analytics/posts` + dedupe + `views` alias) | Manual diff check | PASS — spec synced cleanly. |
| INV-1 | `AnalyticsService.java` (`selectLatestSnapshotsPerPost`) | `AnalyticsSummaryTests.postsEndpointDeduplicatesJoinsJobMetadataFiltersAndSorts` | PASS — older snapshots excluded from `/posts`. |
| INV-3 | `AnalyticsService.java` (`views` mapped from `impressions`) | `AnalyticsSummaryTests` | PASS — no destructive DB change. |
| INV-4 | `AnalyticsService.java` (`computeEngagementScore`) | `AnalyticsSummaryTests` | PASS — weighted score unchanged. |
| INV-5 | `InsightsPostExplorer.tsx`, `insights.css`, `SecretRedactor` | `oxlint --deny-warnings` + `AnalyticsSummaryTests` | PASS — uses `DESIGN.md` tokens; errors redacted. |
| INV-6 | `AnalyticsController.java`, `AnalyticsService.java` | `AnalyticsSummaryTests.postsEndpointKeepsOrphanedInsightsAndRejectsInvalidParameters` | PASS — account scoping & strict `400` validation verified. |

## Review

- **Level:** `medium` (fresh independent `research` subagent two-pass review, session model fallback; `Reviewer target` unspecified).
- **Verdict:** 3 actionable defects + 2 polish items — all fixed and re-verified fresh:
  1. `[Medium]` Derived `effectivePillarFilter` / `effectiveToneFilter` against current options so switching accounts never leaves a stale hidden filter.
  2. `[Low]` Qualified `.insights-posts-table th/td.insights-posts-num-col` and `.insights-posts-action-col` selectors so right-alignment wins over `th, td` `text-align: left`.
  3. `[Low]` Added `brokenThumbUrls` `onError` fallback rendering `<ImageOff size={15} />` when a thumbnail URL fails to load.
  4. `[Low]` Updated link label to `"View in Queue"` with descriptive `aria-label` and rendered `"Deleted"` for deleted-job orphans instead of a 404 link.
  5. `[Low]` Matched Refresh button spinner state to `isRefreshing || postsQuery.isFetching`.
- **Unverified items:** Live browser table rendering and `/queue?jobId=` click-through marked `NOT VERIFIED`.
