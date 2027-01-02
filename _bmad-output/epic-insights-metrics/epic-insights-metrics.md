---
type: epic
title: "Insights Raw Metrics, Per-Post Explorer, Trends & Manual Logging"
status: done
covers: []
okrs: ["OKR-1", "OKR-2", "OKR-3"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-4", "INV-5", "INV-6", "INV-7"]
sources:
  - docs/specs/automation_spec.md
  - carousel-maker-ui/DESIGN.md
companions:
  - carousel-maker-ui/DESIGN.md
  - docs/specs/automation_spec.md
after: []
refined: true
risk: medium
---

# Insights Raw Metrics, Per-Post Explorer, Trends & Manual Logging

## Description

`insta-api` already collects and stores `views` (in `post_insights.impressions`), `reach`, `likes`, `comments`, `saved`, and `shares` from Meta Graph API v25.0, yet `GET /api/v1/analytics/summary` only exposes weighted engagement-score averages and `/insights` lacks raw metrics, a **Collect Now** action, per-post visibility, trends, format comparison, and manual entry. This epic surfaces every already-collected metric safely using latest-snapshot-per-post deduplication while preserving historical snapshot rows for trends, built directly against `carousel-maker-ui/DESIGN.md` and inline contracts.

## Outcome

Creators open `/insights` to trigger collection on demand, inspect accurate non-duplicated Views, Reach, Likes, Comments, Saves, Shares, and Engagement Score at account, pillar, tone, format, and post level, track performance over time, and manually backfill missing insights without leaving the dashboard.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-1 | Raw metric visibility & accurate non-duplicated totals on `/insights` | `/summary` returns only weighted engagement averages; no Collect Now button; repeated polls create duplicate rows | `/summary` returns additive deduplicated `totals`/`averages`/`pillarMetrics`/`toneMetrics` + `totalPosts` + `lastCollectedAt`; Collect Now works in UI | Switching Pillar/Tone breakdown metric re-ranks rows with `n=` counts; repeated collect calls never double-count totals | `useAutoQueueInsights.ts` and all existing summary tests stay green with zero regressions | `AnalyticsSummaryTests.java` (dedupe cases) + `insights.test.ts` + live `/insights` check | S1 |
| OKR-2 | Post-level attribution & Queue diagnosability | No per-post analytics API or table on `/insights` | `GET /api/v1/analytics/posts` returns deduplicated post metrics joined with `jobs` metadata; sortable/filterable explorer links to `/queue?jobId=` | Orphaned insights (null/missing job) render safely without errors; `400` returned on invalid query params | `docs/specs/automation_spec.md` synced to shipped analytics contract | `AnalyticsSummaryTests.java` + `insights.test.ts` + live `/insights` -> `/queue?jobId=` check | S2 |
| OKR-3 | Time-window trends, format splits & manual backfill | No date filter, no trend series, no format breakdown, no UI for `POST /api/v1/analytics/insights` | `7d`/`30d`/`90d`/`All` filter syncs `/summary`, `/posts`, and `/trends`; Format Performance panel shows all 4 formats; Log Insight modal persists via existing endpoint | Trend chart aggregates retained historical snapshots per bucket without double-counting posts | `docs/specs/automation_spec.md` updated with trends, `formatMetrics`, date filters, and manual logging flow | `AnalyticsSummaryTests.java` + `insights.test.ts` + live `/insights` check | S3 |

## Invariants

- **INV-1 — Latest-snapshot deduplication:** `AnalyticsService` shall compute KPI totals, averages, pillar/tone/format metrics, and per-post rows from the single latest `PostInsight` row per unique post (keyed by `jobId`, falling back to `instagramMediaId`, and treating rows with both null/blank as distinct by `id`, ordered by `capturedAt DESC, id DESC`) while retaining older snapshot rows in `post_insights` for trends.
- **INV-2 — Backward-compatible summary contract:** `GET /api/v1/analytics/summary` shall preserve existing top-level fields (`totalSamples`, `avgEngagementByPillar`, `avgEngagementByTone`, `recommendedPillar`) with unchanged semantics for `useAutoQueueInsights.ts` and existing tests, adding `totalPosts`, `lastCollectedAt`, `totals`, `averages`, `pillarMetrics`, `toneMetrics`, and (in S3) `formatMetrics` strictly additively.
- **INV-3 — Canonical views naming without destructive migration:** API responses and UI labels shall expose Meta's unified view count under `views` mapped from `post_insights.impressions`; migrations shall not drop or rename `post_insights.impressions`.
- **INV-4 — Existing weighted engagement score preserved:** `AnalyticsService.computeEngagementScore` (`round(((saved * 3 + shares * 4 + likes + comments * 2) / max(reach, 1)) * 10000) / 100`) shall remain unchanged across all calculations.
- **INV-5 — Design & secret-redaction parity:** New `/insights` components (extracted under `carousel-maker-ui/src/components/insights/`) shall use tokens from `carousel-maker-ui/DESIGN.md` and `carousel-maker-ui/src/styles/insights.css`; API error messages shall remain scrubbed via `SecretRedactor.redact` with zero raw Instagram tokens exposed.
- **INV-6 — Multi-account scoping & validation:** Every analytics endpoint (`summary`, `posts`, `trends`) shall honor optional `instagramAccountId` scoping (never mixing accounts when set) and return `400 Bad Request` with `{"error": "..."}` on malformed UUIDs, unknown enum/sort values, or invalid date bounds.
- **INV-7 — Portable additive Flyway migrations:** Any additive index migration on `post_insights` shall use standard SQL compatible with both PostgreSQL and H2 `MODE=PostgreSQL` (`TIMESTAMP WITH TIME ZONE`, no PostgreSQL-only syntax).

## Requirements

- **REQ-01 (OKR-1) — Latest-snapshot deduplication selector:** WHEN `AnalyticsService` aggregates KPI totals, averages, breakdowns, or per-post rows, it shall select only the latest `PostInsight` row per unique post (`jobId`, fallback `instagramMediaId`, fallback row `id`, ordered by `capturedAt DESC, id DESC`) while keeping older snapshot rows in `post_insights` (adding a Flyway index on `(job_id, captured_at)` if needed under `INV-7`).
- **REQ-02 (OKR-1) — Additive summary metrics payload:** WHEN `GET /api/v1/analytics/summary` succeeds, `insta-api` shall return existing fields (`totalSamples` counting all rows, `avgEngagementByPillar`, `avgEngagementByTone`, `recommendedPillar`) plus `totalPosts`, `lastCollectedAt`, `totals` (`views`, `reach`, `likes`, `comments`, `saved`, `shares`, `engagementScore`), `averages` (`views`, `reach`, `likes`, `comments`, `saved`, `shares`, `engagementScore`), `pillarMetrics`, and `toneMetrics` keyed verbatim with `postCount` and per-metric averages.
- **REQ-03 (OKR-1) — Collect Now UI action & feedback:** WHEN the user clicks **Collect Now** on `/insights`, `carousel-maker-ui` shall call `POST /api/v1/analytics/collect`, disable the button while pending, display `{ collected, skipped, failed }` counts on completion (or an error alert on failure without clearing loaded metrics), and invalidate analytics queries.
- **REQ-04 (OKR-1) — KPI metrics strip & Last Collected timestamp:** WHEN `/insights` renders a loaded summary, `carousel-maker-ui` shall display deduplicated `totals` and per-post `averages` for Views, Reach, Likes, Comments, Saves, Shares, and Weighted Engagement Score alongside `totalPosts` and `lastCollectedAt` in an extracted `src/components/insights/` component.
- **REQ-05 (OKR-1) — Breakdown metric switcher & post counts:** WHEN the user selects a metric (`engagementScore`, `views`, `reach`, `likes`, `comments`, `saved`, `shares`) on the Pillar or Tone breakdown panel, `carousel-maker-ui` shall re-rank and render rows by that metric with each row displaying its `n=` deduplicated post count while preserving click-to-sync into Discovery.
- **REQ-06 (OKR-2) — Per-post analytics endpoint:** WHEN `GET /api/v1/analytics/posts` is called with optional `instagramAccountId`, `pillar`, `tone`, `mediaFormat`, `sort`, `dir`, and optional `from`/`to`/`tz` parameters, `insta-api` shall return latest deduplicated `PostInsight` rows joined with `jobs` metadata (`jobId`, `topic`, `mediaFormat`, `thumbnailUrl`, `instagramAccountId`, `instagramMediaId`, `pillar`, `tone`, `publishedAt`, `capturedAt`, `views`, `reach`, `likes`, `comments`, `saved`, `shares`, `engagementScore`).
- **REQ-07 (OKR-2) — Per-post validation & orphan handling:** IF `GET /api/v1/analytics/posts` receives a malformed `instagramAccountId`, unknown `mediaFormat` or `sort`, invalid `tz`, or single/invalid/inverted `from`/`to` bounds, THEN `insta-api` shall return `400 Bad Request` with a redacted `{"error": "..."}` body; IF a `PostInsight` row has no matching `Job`, THEN `insta-api` shall still return the row with nullable job fields instead of dropping it or failing.
- **REQ-08 (OKR-2) — Post Performance Explorer UI:** WHEN `/insights` loads post metrics, `carousel-maker-ui` shall render an extracted `src/components/insights/` Post Performance explorer showing thumbnail/fallback, topic, format badge (`CAROUSEL` / `SINGLE_IMAGE` / `STORY` / `REEL`), account handle, pillar/tone, Views, Reach, Likes, Comments, Saves, Shares, Engagement Score, and captured timestamp, with filtering (account, pillar, tone, format, topic search) and sortable columns.
- **REQ-09 (OKR-2) — Queue deep-link navigation:** WHEN the user clicks **View in Queue** on a post row with a non-null `jobId`, `carousel-maker-ui` shall navigate to `/queue?jobId=<jobId>`, reusing `QueuePage`'s existing deep-link handler.
- **REQ-10 (OKR-2) — Spec sync for core metrics & posts:** WHEN `S2` completes, `docs/specs/automation_spec.md` shall document latest-snapshot deduplication, the extended `GET /api/v1/analytics/summary` payload, `GET /api/v1/analytics/posts`, and the `views` alias over `post_insights.impressions`.
- **REQ-11 (OKR-3) — Time-window filtering across analytics:** WHEN the user selects a date range (`7d`, `30d`, `90d`, or `All`) on `/insights`, `carousel-maker-ui` shall pass matching `from`, `to`, and browser `tz` query parameters to `GET /api/v1/analytics/summary`, `GET /api/v1/analytics/posts`, and `GET /api/v1/analytics/trends`, updating all views consistently (and `insta-api` shall return `400 Bad Request` on invalid bounds).
- **REQ-12 (OKR-3) — Historical trends endpoint & chart:** WHEN `GET /api/v1/analytics/trends` is called with optional `instagramAccountId` and `from`/`to`/`tz` (default last `30d`), `insta-api` shall aggregate retained historical snapshots per calendar bucket in `tz` (using each post's latest snapshot as of that bucket end so totals never double-count) and `carousel-maker-ui` shall render an interactive SVG chart styled with `DESIGN.md` tokens for Views, Reach, and Weighted Engagement over time.
- **REQ-13 (OKR-3) — Media format comparison panel:** WHEN `GET /api/v1/analytics/summary` returns `formatMetrics` grouped by `Job.mediaFormat` (`CAROUSEL`, `SINGLE_IMAGE`, `STORY`, `REEL`, bucketing orphaned null-format rows as `UNKNOWN`), `carousel-maker-ui` shall render a Format Performance breakdown showing `postCount` and averages across all metrics.
- **REQ-14 (OKR-3) — Manual insight entry modal:** WHEN the user opens **Log Insight** on `/insights`, supplies a `pillar` (or selects a published job) and non-negative numeric metrics (`views`, `reach`, `likes`, `comments`, `saved`, `shares`), and submits, `carousel-maker-ui` shall call `POST /api/v1/analytics/insights` (mapping UI `views` to the request's `impressions` field), keep form input intact on `400`/network error, and invalidate summary/posts/trends queries on success.
- **REQ-15 (OKR-3) — Final spec sync for trends & manual logging:** WHEN `S3` completes, `docs/specs/automation_spec.md` shall document `GET /api/v1/analytics/trends`, `formatMetrics`, date-range parameters on `/summary`, and the manual logging UI flow.

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **S1** | Latest-snapshot KPIs, Collect Now, and metric breakdowns | REQ-01, REQ-02, REQ-03, REQ-04, REQ-05 | INV-1, INV-2, INV-3, INV-4, INV-5, INV-6, INV-7 | OKR-1 |
| **S2** | Per-post performance explorer linked to Queue | REQ-06, REQ-07, REQ-08, REQ-09, REQ-10 | INV-1, INV-3, INV-4, INV-5, INV-6 | OKR-2 |
| **S3** | Trends, date-range filter, format split, and manual logging | REQ-11, REQ-12, REQ-13, REQ-14, REQ-15 | INV-1, INV-2, INV-3, INV-4, INV-5, INV-6 | OKR-3 |

## Done when

- Repeated `POST /api/v1/analytics/collect` runs do not inflate `totalPosts`, KPI `totals`, `averages`, or `/posts` rows, while `totalSamples` remains intact for backward compatibility (`OKR-1`, `INV-1`, `INV-2`).
- `/insights` shows **Collect Now** feedback, `lastCollectedAt`, Views/Reach/Likes/Comments/Saves/Shares/Score KPIs, and a metric-selectable Pillar/Tone breakdown with `n=` counts (`OKR-1`, `INV-3`, `INV-4`, `INV-5`).
- Per-post explorer filters by account/pillar/tone/format/search, sorts by every metric, handles orphaned rows cleanly, and links straight to `/queue?jobId=<jobId>` (`OKR-2`, `INV-6`).
- `7d`/`30d`/`90d`/`All` window syncs `/summary`, `/posts`, and `/trends`; Format Performance compares all 4 media formats; **Log Insight** persists through `POST /api/v1/analytics/insights` and refreshes all views (`OKR-3`).
- `insta-api` `fastTest --offline`, `carousel-maker-ui` `npm test`, `npm run typecheck`, `npm run lint`, and `npm run build` pass, and `docs/specs/automation_spec.md` matches the shipped contract.

## Boundaries

- Non-goal: Format-specific Meta metrics (`total_interactions`, Reels `ig_reels_avg_watch_time`, Story 24h `replies`).
- Non-goal: Account-level Meta metrics (`follower_count`, `profile_views`).
- Non-goal: Threads insights collection (no collector exists despite `V9__threads_publishing.sql`).
- Non-goal: Renaming or dropping DB column `post_insights.impressions`.
- Non-goal: `auth-service` JWT resource-server wiring on `/api/v1/analytics/*`.
- Touch point: `carousel-maker-ui/src/pages/QueuePage.tsx` — consumed read-only via existing `?jobId=<jobId>` deep link; owner: existing queue feature.
- Touch point: `carousel-maker-ui/src/hooks/useAutoQueueInsights.ts` — must continue reading `totalSamples`, `avgEngagementByPillar`, and `recommendedPillar` unchanged; owner: existing auto-queue feature.

## References

- spec — `docs/specs/automation_spec.md`
- design — `carousel-maker-ui/DESIGN.md`

## Notes

- Decision: 2027-01-02 — Scope includes all three vertical stories (`S1 -> S2 -> S3`) in one shared analytics lane (`order: 1, 2, 3`).
- Decision: 2027-01-02 — Dedupe KPI totals, averages, breakdowns, and post rows by latest snapshot per unique post while retaining historical `post_insights` rows for trends; keep `totalSamples` for compatibility and add `totalPosts`.
- Decision: 2027-01-02 — Skip fresh chats for Sally (`ux-epic`) and Winston (`arch-epic`); build directly against `carousel-maker-ui/DESIGN.md` and inline contracts (matching `epic-studio-parity-and-ai`).
- Decision: 2027-01-02 — Keep only the existing weighted engagement score formula (`INV-4`); no unweighted Engagement Rate percentage added.
- Decision: 2027-01-02 — Keep `avgEngagementByPillar` and `avgEngagementByTone` calculated over all rows (`totalSamples`) for backward compatibility with existing tests, while `totals`, `averages`, `pillarMetrics`, `toneMetrics`, and `totalPosts` use latest-snapshot-per-post deduplication.
