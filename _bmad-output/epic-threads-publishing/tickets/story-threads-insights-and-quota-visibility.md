---
id: 4
type: story
title: "Threads insights and publishing quota visibility"
parent: epic-threads-publishing
covers: ["REQ-14", "REQ-15"]
okrs: ["OKR-4"]
invariants: ["INV-1", "INV-6"]
context:
  - insta-api/src/main/java/com/instaworkflow/api/service/AnalyticsService.java
  - insta-api/src/main/java/com/instaworkflow/api/controller/AnalyticsController.java
  - insta-api/src/main/java/com/instaworkflow/api/entity/PostInsight.java
  - _bmad-output/epic-threads-publishing/arch-epic-threads/arch-epic-threads.md
  - _bmad-output/epic-threads-publishing/arch-epic-threads/contract.yaml
after: [1]
refined: true
hitl: false
risk: low
---

# Threads insights and publishing quota visibility

## Description

Adds Threads performance tracking and 24-hour API quota visibility on top of Story 1 so operators can compare Instagram vs. Threads engagement and monitor remaining daily Threads posts (`250`/24h cap).

**What changes:**
- **Database (`V13__threads_insights.sql`):** Adds `platform` (default `'INSTAGRAM'`), `threads_account_id`, and `threads_media_id` to `post_insights`.
- **Insights:** Extends `AnalyticsService` to fetch Threads post metrics from `graph.threads.net` for jobs with non-blank `threadsMediaId` inside per-job error isolation.
- **Quota API:** Adds `GET /api/v1/threads-accounts/{id}/publishing-limit` proxying `GET /{threads-user-id}/threads_publishing_limit` (and surfaces the badge in the Threads account UI when Story 3 is present).

## Requirements

- **REQ-14 — Threads insights collection:** `AnalyticsService` shall ingest post insights from `graph.threads.net` for jobs with non-blank `threadsMediaId` into `post_insights` (`platform = 'THREADS'`, `threads_account_id`, `threads_media_id`), isolating per-account failures with `SecretRedactor` while keeping existing Instagram insights collection and unscoped summaries intact.
- **REQ-15 — Publishing limit endpoint & quota display (OKR-4):** `GET /api/v1/threads-accounts/{id}/publishing-limit` shall proxy `GET /{threads-user-id}/threads_publishing_limit` returning `{ quotaUsage, quotaTotal, durationSeconds }`, return `404` for unknown accounts and `502` on upstream Threads errors (redacted), and display remaining quota in the Threads account UI once Story 3 lands.

## Invariants & Boundaries

- Binding invariants: `INV-1` (additive `V13` defaulting existing rows to `'INSTAGRAM'`), `INV-6` (`SecretRedactor` on upstream errors/logs).
- Must not change: Existing Instagram Insights collection (`views,reach,saved,shares`) or `GET /api/v1/analytics/recommended-pillar` behavior.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| REQ-14 | Job with `threadsMediaId` during `collectInsights()` | Inserts `post_insights` row with `platform = 'THREADS'` and `threadsAccountId`; continues on single-account failure | Mocked `RestClient` unit test |
| REQ-15 | `GET /api/v1/threads-accounts/{id}/publishing-limit` (valid / missing / upstream 500) | `200` with quota JSON / `404` / `502` with redacted error | MockMvc + mocked `RestClient` test |

Verify: Run `.\gradlew.bat test --offline` in `insta-api/` covering Threads insights and publishing-limit tests.

## References

- parent — _bmad-output/epic-threads-publishing/epic-threads-publishing.md, section Requirements
- architecture — _bmad-output/epic-threads-publishing/arch-epic-threads/arch-epic-threads.md (AD-1, AD-8)
- contract — _bmad-output/epic-threads-publishing/arch-epic-threads/contract.yaml

## Notes

- Decision (2027-01-02): Renumbered from `V11__threads_insights.sql` to `V13__threads_insights.sql` because `epic-insights-metrics` shipped `V10__backfill_post_insight_metadata.sql` and `V11__add_post_insights_lookup_indexes.sql`.
