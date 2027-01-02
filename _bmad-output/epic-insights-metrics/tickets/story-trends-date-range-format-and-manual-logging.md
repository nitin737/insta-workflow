---
id: 3
type: story
title: "Trends, date-range filter, format split, and manual logging"
parent: "epic-insights-metrics"
covers: ["REQ-11", "REQ-12", "REQ-13", "REQ-14", "REQ-15"]
okrs: ["OKR-3"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-4", "INV-5", "INV-6"]
context:
  - carousel-maker-ui/DESIGN.md
  - docs/specs/automation_spec.md
  - insta-api/src/main/java/com/instaworkflow/api/service/AnalyticsService.java
  - insta-api/src/main/java/com/instaworkflow/api/controller/AnalyticsController.java
  - insta-api/src/main/java/com/instaworkflow/api/dto/CreatePostInsightRequest.java
  - carousel-maker-ui/src/pages/InsightsPage.tsx
  - carousel-maker-ui/src/services/instaApi.ts
after: [1, 2]
refined: true
hitl: false
risk: medium
---

# Trends, date-range filter, format split, and manual logging

## Description

Complete the `/insights` analytics loop by turning retained historical snapshots into trends, adding consistent time-window filtering and media-format comparisons, and exposing a **Log Insight** modal backed by the existing `POST /api/v1/analytics/insights` endpoint.

- **Backend:** Add optional `from`/`to`/`tz` window filtering and `formatMetrics` to `GET /api/v1/analytics/summary`, plus `GET /api/v1/analytics/trends` bucketing historical snapshots without double-counting posts.
- **Frontend & spec:** Add `7d` / `30d` / `90d` / `All` range controls, an accessible SVG trend chart styled with `DESIGN.md` tokens, a Format Performance breakdown (`CAROUSEL` / `SINGLE_IMAGE` / `STORY` / `REEL`), and a **Log Insight** modal, then sync `docs/specs/automation_spec.md`.

## Requirements

- **REQ-11 (OKR-3) — Time-window filtering across analytics:** WHEN `from`/`to`/`tz` query parameters are supplied to `GET /api/v1/analytics/summary`, `GET /api/v1/analytics/posts`, or `GET /api/v1/analytics/trends`, `insta-api` shall interpret `YYYY-MM-DD` bounds in `tz` (default `UTC`, matching `GET /api/v1/carousels` `[from, to)` semantics) and return `400 Bad Request` on single, invalid, or inverted bounds; WHEN the user selects `7d`, `30d`, `90d`, or `All` on `/insights`, `carousel-maker-ui` shall pass matching `from`/`to`/browser `tz` (or omit for `All`) to all three queries together.
- **REQ-12 (OKR-3) — Historical trends endpoint & chart:** WHEN `GET /api/v1/analytics/trends` is called with optional `instagramAccountId` and `from`/`to`/`tz` (defaulting to the last `30` days in `tz`), `insta-api` shall return ordered daily buckets `{ date, postCount, views, reach, likes, comments, saved, shares, avgEngagementScore }` using each unique post's latest snapshot captured on or before that bucket end so totals never double-count; `carousel-maker-ui` shall render an extracted `src/components/insights/` SVG trend chart letting the user toggle between `Views`, `Reach`, and `Engagement Score`.
- **REQ-13 (OKR-3) — Media format comparison panel:** WHEN `GET /api/v1/analytics/summary` returns `formatMetrics` keyed by `Job.mediaFormat` (`CAROUSEL`, `SINGLE_IMAGE`, `STORY`, `REEL`, bucketing orphaned/blank format rows under `UNKNOWN`) with `{ postCount, avgViews, avgReach, avgLikes, avgComments, avgSaved, avgShares, avgEngagementScore }`, `carousel-maker-ui` shall render a Format Performance breakdown panel styled with `DESIGN.md` tokens showing `postCount` and averages across metrics.
- **REQ-14 (OKR-3) — Manual insight entry modal:** WHEN the user opens **Log Insight** on `/insights`, selects an optional published job (or supplies a required `pillar`, optional `tone`, and optional `instagramAccountId`), enters non-negative integer metrics (`views`, `reach`, `likes`, `comments`, `saved`, `shares`), and submits, `carousel-maker-ui` shall call `POST /api/v1/analytics/insights` (mapping UI `views` to `impressions` on `CreatePostInsightRequest`), invalidate summary/posts/trends queries on `200 OK`, and preserve form state while displaying inline error copy on `400`/network failure.
- **REQ-15 (OKR-3) — Final spec sync for trends & manual logging:** WHEN `S3` completes, `docs/specs/automation_spec.md` shall document `GET /api/v1/analytics/trends`, `formatMetrics`, `from`/`to`/`tz` support on `/summary`, and the `/insights` manual logging modal.

## Invariants & Boundaries

- Binding invariants: `INV-1` (Latest-snapshot deduplication), `INV-2` (Backward-compatible summary contract), `INV-3` (Canonical `views` naming without destructive migration), `INV-4` (Existing weighted engagement score preserved), `INV-5` (Design & secret-redaction parity), `INV-6` (Multi-account scoping & validation).
- Must not change: `CreatePostInsightRequest` existing JSON field names (`impressions`, `reach`, `saved`, `shares`, `likes`, `comments`) and validation rules; no third-party charting dependency required (keep lightweight SVG matching `InsightsPage.tsx` patterns).

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| REQ-11 | `GET /api/v1/analytics/summary?from=2027-01-01&to=2027-01-03&tz=Asia/Kolkata` and inverted/single bounds | Valid window excludes out-of-range snapshots; invalid/single/inverted bounds return `400 {"error":...}` | `AnalyticsSummaryTests.java` |
| REQ-12 | Post has snapshot day 1 (`views=100`) and day 3 (`views=250`), queried over days 1–3 | Day 1 bucket `views=100`, day 2 bucket `views=100`, day 3 bucket `views=250`, `postCount=1` on every day | `AnalyticsSummaryTests.java` |
| REQ-13 | `CAROUSEL`, `REEL`, and orphaned (`jobId=null`) snapshots | `formatMetrics` groups under `CAROUSEL`, `REEL`, and `UNKNOWN` with accurate `postCount` and averages | `AnalyticsSummaryTests.java` |
| REQ-14 | Submit valid Log Insight form + invalid `400` response (missing pillar / negative number) | Valid request posts `impressions` mapped from `views` and refreshes queries; `400` keeps user input intact with inline error | `carousel-maker-ui/tests/insights.test.ts` + live UI check |
| REQ-15 | Review `docs/specs/automation_spec.md` Analytics section | Documents `/trends`, `formatMetrics`, date filters, and manual logging flow | Manual diff check |

Verify: On `/insights`, toggle between `7d`, `30d`, `90d`, and `All` to see KPIs, trend chart, format panel, and posts update together; click **Log Insight**, record a snapshot with `views=500`, and confirm the new snapshot updates totals, trend bucket, and post table immediately.

## References

- parent — `_bmad-output/epic-insights-metrics/epic-insights-metrics.md`, section Requirements
- design — `carousel-maker-ui/DESIGN.md`
- spec — `docs/specs/automation_spec.md`
