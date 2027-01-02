---
epic: epic-insights-metrics
date: 2027-01-02
verdict: accepted-with-open-items
criteria: declared
headless: false
---

# Retrospective — `epic-insights-metrics`

## Epic summary

- **Ticket statuses** (`tickets.py status epic-insights-metrics`, 3 total, `pending_tickets: []`):
  - **S1** (`story-latest-snapshot-kpis-and-collect.md`): `built` (`state: review`, `e288ec9`, Flyway fixture fix `01c80a0`)
  - **S2** (`story-per-post-performance-explorer.md`): `built` (`state: review`, `1434739`)
  - **S3** (`story-trends-date-range-format-and-manual-logging.md`): `built` (`state: review`, `23b7b33`)
- **Trace note** (`tickets.py trace epic-insights-metrics`): `uncovered_ids: []`, `dangling_covers: []`, `dangling_invariants: []`, `missing_context: []`, `clean: false` solely because S1–S3 result receipts omit literal `OKR-1`/`OKR-2`/`OKR-3` rows in `## Verification & AC Proof`.
- **Sources checked:**
  - `epic-insights-metrics.md`, `tickets/tickets.toml`, all 3 `tickets/*-result.md` files
  - `git show --stat e288ec9 01c80a0 1434739 23b7b33` and `docs/specs/automation_spec.md` diff in `23b7b33`
  - `REVIEW.md`, `insta-api/AGENTS.md`, `carousel-maker-ui/AGENTS.md`, `docs/specs/automation_spec.md` (lines 184–230)
  - Closure Validator read-only code check on `AnalyticsService.java`, `AnalyticsController.java`, `V11__add_post_insights_lookup_indexes.sql`, `InsightsPage.tsx`, `carousel-maker-ui/src/components/insights/*`, and `useAutoQueueInsights.ts`
  - Note: `git status --short` shows 18 uncommitted `carousel-maker-ui/` files (including 2 copy edits in `InsightsPage.tsx`) unrelated to retrospective changes.

## Environment improvements (ranked, cited)

1. **[Applied — `REVIEW.md` tighten, `insta-api`] Preserve committed Flyway migration checksums & align legacy test fixtures**
   - *Source:* `01c80a0` (`FlywaySharedDatabaseMigrationTests.java`) and S1 result (`story-latest-snapshot-kpis-and-collect-result.md`). Committed `V10__backfill_post_insight_metadata.sql` needed pre-E02 columns present in the H2 fixture without modifying `V10`'s checksum.
   - *Action:* Tighten the existing `Flyway & H2 parity` bullet in `REVIEW.md` to remind reviewers never to edit committed migrations for test failures and to keep pre-existing fixture schemas aligned with real columns before the migration under test.
2. **[Applied — `REVIEW.md` tighten, `carousel-maker-ui`] Derived hero/summary cards & entity-switch form reset hygiene**
   - *Source:* S1 review #1 (`topPillar`/`topTone` hero cards disagreed with deduplicated Breakdown `#1`), S2 review #1 (`effectivePillarFilter`/`effectiveToneFilter` guard on account switch), and S3 review #1, #2, #6 (`LogInsightModal` resetting `instagramMediaId`/`instagramAccountId` on job switch, blank default `tone` to inherit linked job tone, and syncing `instagramAccountId` on reopen).
   - *Action:* Tighten existing `carousel-maker-ui` bullets in `REVIEW.md`: derive KPI/hero highlights from the same dataset as breakdowns, guard filters when parent options change, and explicitly clear/sync coupled fields (with blank defaults where inheritance applies) on modal reopen or linked-entity switches.
3. **[Applied — `REVIEW.md` add, `insta-api`] Cross-endpoint null/blank grouping parity**
   - *Source:* Closure check on `AnalyticsService.java` (`getSummary().formatMetrics` buckets null/blank `job.mediaFormat` as `"UNKNOWN"`, while `getPostMetrics()` defaults it to `"CAROUSEL"` via `MediaFormat.defaultIfNull`).
   - *Action:* Add one concise check under `## insta-api` in `REVIEW.md` to verify endpoints deriving labels from the same nullable entity column agree on blank/null fallback rules.
4. **[Applied — `REVIEW.md` add, `carousel-maker-ui`] Table/grid CSS specificity & zero-rounded delta formatting**
   - *Source:* S2 review #2 (`insights.css` needed `.insights-posts-table th/td.insights-posts-num-col` to override `th, td { text-align: left }`), S1 review #3 (`formatMetricDelta` rounded-zero guard avoiding `"-0 vs avg"`).
   - *Action:* Note in `REVIEW.md` to qualify utility alignment classes against base `th, td` selectors when live visual QA is unavailable, and guard signed numeric formatters against `-0` / `+0` after rounding.
5. **[Proposed — Spec hygiene] Sync `docs/specs/automation_spec.md` §3.D line 187**
   - *Source:* Closure check on `docs/specs/automation_spec.md:187` — still reads `managed by Flyway V1/V2` even though §3.A documents `V10`/`V11`, `GET /posts`, `GET /trends`, and `LogInsightModal`.
   - *Action:* Update line 187 to reference `V1`/`V2`/`V10`/`V11` and point to §3.A for the deduplication, `/posts`, and `/trends` contracts.
6. **[Proposed — Trace hygiene] Include literal `OKR-N` rows in `*-result.md` proof tables**
   - *Source:* `tickets.py trace epic-insights-metrics` flagged `missing_ids: ["OKR-1"]` / `["OKR-2"]` / `["OKR-3"]`.
   - *Action:* No `AGENTS.md` change (avoid bloat); when writing future `*-result.md` receipts, include one row per covered `OKR-N` so `tickets.py trace` reports `clean: true`.
7. **[What worked well — no change needed]**
   - `epic-studio-parity-and-ai` retro rules paid off: zero `oxlint --deny-warnings` churn commits, clean `docs/specs/automation_spec.md` §3.A updates inside each story commit, and zero regressions in `useAutoQueueInsights.ts` or legacy summary consumers. No new `AGENTS.md` rules needed.

## Optional code follow-ups (for `bmad-agent-dev`, not edited here)

- **Blank `job.mediaFormat` parity** (`insta-api/src/main/java/com/instaworkflow/api/service/AnalyticsService.java`): align `getSummary().formatMetrics` (`"UNKNOWN"`) and `getPostMetrics()` (`MediaFormat.defaultIfNull` -> `"CAROUSEL"`) for real jobs with null/blank `mediaFormat`.
- **0-post format rows** (`carousel-maker-ui/src/components/insights/InsightsFormatBreakdown.tsx`): decide whether to display empty placeholder rows for missing formats so all 4 formats always compare side by side.
- **Job picker cap hint** (`carousel-maker-ui/src/components/insights/LogInsightModal.tsx`): note that the job dropdown lists the 20 most recent jobs (`fetchCarouselJobs()`).
- **Unverified live `/insights` E2E checks (S1–S3):** run Collect Now twice against live `insta-api` + DB, check responsive layout at `390px`/`1280px`, click **View in Queue** (`/queue?jobId=<jobId>`), verify `7d`/`30d`/`90d`/`All` transitions + `InsightsTrendChart` hover/focus readout, and test **Log Insight** submit/error persistence.

## Verdict

- **Verdict:** `accepted-with-open-items` (`criteria: declared`, `pending_tickets: []`)
- **Basis:** All 3 stories (`S1`–`S3`) are `built`, reviewed at `medium`, fixed, and committed (`e288ec9`, `01c80a0`, `1434739`, `23b7b33`) with passing recorded test suites (`AnalyticsSummaryTests` 16/16, `carousel-maker-ui` 323/323, `tsc`, `oxlint --deny-warnings`, `vite build`). Remaining items are live browser QA across S1–S3, the minor §3.D line 187 doc reference, and small optional code nuances.
- **Next step:** Apply any approved `REVIEW.md` / `automation_spec.md` edits below, then hand back to Sofia (`bmad-agent-po`) to mark `epic-insights-metrics` and Stories 1–3 `done`.
