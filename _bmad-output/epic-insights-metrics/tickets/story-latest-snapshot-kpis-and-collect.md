---
id: 1
type: story
title: "Latest-snapshot KPIs, Collect Now, and metric breakdowns"
parent: "epic-insights-metrics"
covers: ["REQ-01", "REQ-02", "REQ-03", "REQ-04", "REQ-05"]
okrs: ["OKR-1"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-4", "INV-5", "INV-6", "INV-7"]
context:
  - carousel-maker-ui/DESIGN.md
  - docs/specs/automation_spec.md
  - insta-api/src/main/java/com/instaworkflow/api/service/AnalyticsService.java
  - insta-api/src/main/java/com/instaworkflow/api/controller/AnalyticsController.java
  - carousel-maker-ui/src/pages/InsightsPage.tsx
  - carousel-maker-ui/src/services/instaApi.ts
  - carousel-maker-ui/src/hooks/useAutoQueueInsights.ts
after: []
refined: true
hitl: false
risk: medium
---

# Latest-snapshot KPIs, Collect Now, and metric breakdowns

## Description

Surface the metrics `insta-api` already collects (`views`, `reach`, `likes`, `comments`, `saved`, `shares`) on `/insights` without double-counting repeated hourly or manual polls.

- **Backend:** Deduplicate `post_insights` to the latest snapshot per unique post for aggregates while keeping raw snapshot history intact and preserving all existing `GET /api/v1/analytics/summary` fields.
- **Frontend:** Add a **Collect Now** trigger wired to `POST /api/v1/analytics/collect`, a KPI strip showing deduplicated totals and per-post averages plus `lastCollectedAt`, and a metric switcher with `n=` post counts on the Pillar and Tone breakdown panels (extracted under `carousel-maker-ui/src/components/insights/`).

## Requirements

- **REQ-01 (OKR-1) — Latest-snapshot deduplication selector:** WHEN `AnalyticsService` aggregates KPI totals, averages, or `pillarMetrics`/`toneMetrics`, it shall select only the single latest `PostInsight` row per unique post (`jobId`, falling back to `instagramMediaId`, treating rows with both null/blank as distinct by `id`, ordered by `capturedAt DESC, id DESC`) while retaining older snapshot rows in `post_insights`.
- **REQ-02 (OKR-1) — Additive summary metrics payload:** WHEN `GET /api/v1/analytics/summary` succeeds, `insta-api` shall return existing top-level fields (`totalSamples` counting all rows, `avgEngagementByPillar`, `avgEngagementByTone`, `recommendedPillar`) plus `totalPosts`, `lastCollectedAt` (nullable ISO-8601 UTC `Instant`), `totals` (`views`, `reach`, `likes`, `comments`, `saved`, `shares`, `engagementScore`), `averages` (`views`, `reach`, `likes`, `comments`, `saved`, `shares`, `engagementScore`), `pillarMetrics`, and `toneMetrics` keyed verbatim with `{ postCount, avgViews, avgReach, avgLikes, avgComments, avgSaved, avgShares, avgEngagementScore }`.
- **REQ-02 (OKR-1) — Empty & malformed account summary handling (INV-6):** WHEN zero snapshots match the optional `instagramAccountId`, `GET /api/v1/analytics/summary` shall return `totalSamples: 0`, `totalPosts: 0`, `lastCollectedAt: null`, zeroed `totals`/`averages`, and empty breakdown maps; IF `instagramAccountId` is malformed, THEN `insta-api` shall return `400 Bad Request` with a redacted `{"error": "..."}` body.
- **REQ-03 (OKR-1) — Collect Now UI action & feedback:** WHEN the user clicks **Collect Now** on `/insights`, `carousel-maker-ui` shall call `POST /api/v1/analytics/collect`, disable the button while pending, display `{ collected, skipped, failed }` counts in a status banner on success, and invalidate `['analytics-summary']`; IF the call fails, THEN `carousel-maker-ui` shall show an error alert without clearing currently displayed summary data.
- **REQ-04 (OKR-1) — KPI metrics strip & Last Collected timestamp:** WHEN `/insights` renders a loaded summary, `carousel-maker-ui` shall render an extracted `src/components/insights/` KPI strip displaying deduplicated `totals` and per-post `averages` for Views, Reach, Likes, Comments, Saves, Shares, and Weighted Engagement Score alongside `totalPosts` and formatted `lastCollectedAt` (or `"Never"` when null).
- **REQ-05 (OKR-1) — Breakdown metric switcher & post counts:** WHEN the user selects a metric (`engagementScore`, `views`, `reach`, `likes`, `comments`, `saved`, `shares`) on the Pillar or Tone breakdown panel, `carousel-maker-ui` shall re-rank and render rows by that metric, display `n=<postCount>` on every row, and preserve click-to-sync into Discovery controls and `Bars` / `Radial` chart modes.

## Invariants & Boundaries

- Binding invariants: `INV-1` (Latest-snapshot deduplication), `INV-2` (Backward-compatible summary contract), `INV-3` (Canonical `views` naming without destructive migration), `INV-4` (Existing weighted engagement score preserved), `INV-5` (Design & secret-redaction parity), `INV-6` (Multi-account scoping & validation), `INV-7` (Portable additive Flyway migrations).
- Must not change: `useAutoQueueInsights.ts` reading `totalSamples`, `avgEngagementByPillar`, and `recommendedPillar`; existing `AnalyticsSummaryTests.java` expectations for `totalSamples` and verbatim casing; DB column `post_insights.impressions`.
- Note on migration: If adding an index on `post_insights (job_id, captured_at)`, name it as the next Flyway version after `V10__backfill_post_insight_metadata.sql` (`V11__...`) using standard SQL compatible with PostgreSQL and H2 `MODE=PostgreSQL`.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| REQ-01 / REQ-02 | Two `PostInsight` rows for same `jobId` (older `views=100`, newer `views=240`) + one distinct post (`views=60`) | `totalSamples=3`, `totalPosts=2`, `totals.views=300`, `averages.views=150.0`, `lastCollectedAt` matches newest `capturedAt` | `AnalyticsSummaryTests.java` |
| REQ-01 | Two manual rows with `jobId=null` and `instagramMediaId=null` | Treated as 2 distinct posts via `id`, not collapsed into 1 | `AnalyticsSummaryTests.java` |
| REQ-02 (INV-6) | `GET /api/v1/analytics/summary?instagramAccountId=not-a-uuid` and empty DB | `400 {"error":...}` on bad UUID; zeroed `totals`/`averages` and `lastCollectedAt: null` on empty DB | `AnalyticsSummaryTests.java` |
| REQ-03 | Mocked `POST /api/v1/analytics/collect` returns `{collected:2, skipped:1, failed:0}` and `500` error | Banner renders counts and invalidates summary query; `500` leaves existing KPIs visible | `carousel-maker-ui/tests/insights.test.ts` + live UI check |
| REQ-04 / REQ-05 | `validateAnalyticsSummary` with new fields + legacy 4-field payload; breakdown metric switcher set to `views` / `likes` | Both payloads parse cleanly; rows re-sort by selected metric with `n=` counts; existing `useAutoQueueInsights` still resolves | `carousel-maker-ui/tests/insights.test.ts` + live `/insights` check |

Verify: Start `insta-api` and `carousel-maker-ui`, open `/insights`, click **Collect Now** twice on a published account, and confirm `totalPosts` and KPI **Views / Reach / Likes / Comments / Saves / Shares** totals do not double while `lastCollectedAt` updates and switching the breakdown metric re-orders Pillar/Tone rows with `n=` counts.

## References

- parent — `_bmad-output/epic-insights-metrics/epic-insights-metrics.md`, section Requirements
- design — `carousel-maker-ui/DESIGN.md`
- spec — `docs/specs/automation_spec.md`

## Notes

- Decision: 2027-01-02 — Keep `avgEngagementByPillar` and `avgEngagementByTone` calculated over all rows (`totalSamples`) for exact backward compatibility with existing tests, while `totals`, `averages`, `pillarMetrics`, `toneMetrics`, and `totalPosts` use latest-snapshot-per-post deduplication.
- Reuse AnalyticsService.selectLatestSnapshotsPerPost(rows), GroupMetrics, MetricTotals/Averages, and src/components/insights/* in Stories 2 & 3.
