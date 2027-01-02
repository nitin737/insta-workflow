---
id: 2
type: story
title: "Per-post performance explorer linked to Queue"
parent: "epic-insights-metrics"
covers: ["REQ-06", "REQ-07", "REQ-08", "REQ-09", "REQ-10"]
okrs: ["OKR-2"]
invariants: ["INV-1", "INV-3", "INV-4", "INV-5", "INV-6"]
context:
  - carousel-maker-ui/DESIGN.md
  - docs/specs/automation_spec.md
  - insta-api/src/main/java/com/instaworkflow/api/service/AnalyticsService.java
  - insta-api/src/main/java/com/instaworkflow/api/controller/AnalyticsController.java
  - carousel-maker-ui/src/pages/InsightsPage.tsx
  - carousel-maker-ui/src/pages/QueuePage.tsx
  - carousel-maker-ui/src/services/instaApi.ts
after: [1]
refined: true
hitl: false
risk: low
---

# Per-post performance explorer linked to Queue

## Description

Let creators see exactly which published posts drove their Views, Reach, Likes, Comments, Saves, Shares, and Engagement Score, and jump straight to any post in `/queue`.

- **Backend:** Expose `GET /api/v1/analytics/posts` returning deduplicated latest snapshots joined with `jobs` metadata (`topic`, `mediaFormat`, thumbnail URL, published timestamp), with strict `400` validation and safe handling for orphaned insights.
- **Frontend & spec:** Add a sortable, filterable Post Performance explorer component under `carousel-maker-ui/src/components/insights/` linking to `/queue?jobId=<jobId>`, and sync `docs/specs/automation_spec.md`.

## Requirements

- **REQ-06 (OKR-2) — Per-post analytics endpoint:** WHEN `GET /api/v1/analytics/posts` is called with optional `instagramAccountId`, `pillar`, `tone`, `mediaFormat`, `sort` (`capturedAt`, `views`, `reach`, `likes`, `comments`, `saved`, `shares`, `engagementScore`, default `capturedAt`), `dir` (`asc`/`desc`, default `desc`), and optional `from`/`to`/`tz` parameters, `insta-api` shall return a JSON array of latest deduplicated post rows containing `id`, `jobId`, `instagramAccountId`, `instagramMediaId`, `topic`, `mediaFormat`, `thumbnailUrl` (`imageUrls[0]` or `coverUrl` when available), `pillar`, `tone`, `publishedAt` (`scheduledAt` else `createdAt`), `capturedAt`, `views`, `reach`, `likes`, `comments`, `saved`, `shares`, and `engagementScore`.
- **REQ-07 (OKR-2) — Per-post validation & orphan handling:** IF `GET /api/v1/analytics/posts` receives a malformed `instagramAccountId`, unknown `mediaFormat`, unknown `sort` or `dir`, invalid `tz`, or single/invalid/inverted `from`/`to` bounds, THEN `insta-api` shall return `400 Bad Request` with a redacted `{"error": "..."}` body; IF a `PostInsight` row has a null or deleted `jobId`, THEN `insta-api` shall still return that row with nullable `topic`, `mediaFormat`, `thumbnailUrl`, and `publishedAt` rather than dropping it or returning `500`.
- **REQ-08 (OKR-2) — Post Performance Explorer UI:** WHEN `/insights` loads post rows via `fetchAnalyticsPosts()`, `carousel-maker-ui` shall render an extracted `src/components/insights/` Post Performance explorer displaying thumbnail/fallback, topic (or `"Orphaned insight"` / media ID), format badge (`CAROUSEL` / `SINGLE_IMAGE` / `STORY` / `REEL`), account handle, pillar/tone, Views, Reach, Likes, Comments, Saves, Shares, Engagement Score, and captured timestamp, supporting filters (account synced with page filter, pillar, tone, format, topic search) and column sorting, plus loading, empty, and error states with retry.
- **REQ-09 (OKR-2) — Queue deep-link navigation:** WHEN the user clicks **View in Queue** on a post row with a non-null `jobId`, `carousel-maker-ui` shall navigate to `/queue?jobId=<jobId>`, reusing `QueuePage`'s existing deep-link handler (and omitting or disabling the link when `jobId` is null).
- **REQ-10 (OKR-2) — Spec sync for core metrics & posts:** WHEN `S2` completes, `docs/specs/automation_spec.md` shall document latest-snapshot deduplication, the extended `GET /api/v1/analytics/summary` payload, `GET /api/v1/analytics/posts`, and the `views` alias over `post_insights.impressions`.

## Invariants & Boundaries

- Binding invariants: `INV-1` (Latest-snapshot deduplication), `INV-3` (Canonical `views` naming without destructive migration), `INV-4` (Existing weighted engagement score preserved), `INV-5` (Design & secret-redaction parity), `INV-6` (Multi-account scoping & validation).
- Must not change: `QueuePage.tsx` `?jobId=` deep-link behavior (consume read-only); existing `GET /api/v1/analytics/summary` fields.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| REQ-06 | 2 snapshots for `jobA` (`CAROUSEL`, `views=500` latest) + 1 snapshot for `jobB` (`REEL`, `views=900`) sorted by `views desc` | Array of length 2 (`jobB` first, `jobA` second with `views=500`, populated `topic`, `mediaFormat`, `thumbnailUrl`) | `AnalyticsSummaryTests.java` |
| REQ-07 | Orphaned row (`jobId` missing/deleted) + calls with bad `sort=bogus`, single `from=2027-01-01`, bad UUID | Orphaned row returned with null job fields (`200`); invalid params return `400 {"error":...}` | `AnalyticsSummaryTests.java` |
| REQ-08 / REQ-09 | `validateAnalyticsPostList` valid & malformed payloads; UI filter/sort helpers; click **View in Queue** | Valid list renders; malformed payload raises `InstaApiError('INVALID_RESPONSE')`; navigation hits `/queue?jobId=<jobId>` | `carousel-maker-ui/tests/insights.test.ts` + live `/insights` check |
| REQ-10 | Review updated `docs/specs/automation_spec.md` Analytics section | Matches live `AnalyticsController` routes, fields, dedupe rule, and `views` mapping | Manual diff check |

Verify: Call `GET /api/v1/analytics/posts?sort=views&dir=desc`, confirm one latest row per post with `topic` and `mediaFormat`, then open `/insights`, filter by `REEL` or search a topic, and click **View in Queue** to confirm `/queue?jobId=<jobId>` highlights the matching job.

## References

- parent — `_bmad-output/epic-insights-metrics/epic-insights-metrics.md`, section Requirements
- design — `carousel-maker-ui/DESIGN.md`
- spec — `docs/specs/automation_spec.md`
