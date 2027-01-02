---
id: 1
type: story
title: "Threads Insights UI (/insights)"
parent: epic-threads-insights-and-crosspost
covers: ["REQ-01", "REQ-02", "REQ-03"]
okrs: ["OKR-1"]
invariants: ["INV-1", "INV-5"]
context:
  - carousel-maker-ui/src/services/instaApi.ts
  - carousel-maker-ui/src/pages/InsightsPage.tsx
  - carousel-maker-ui/src/components/insights/InsightsPostExplorer.tsx
  - carousel-maker-ui/src/components/insights/InsightsFormatBreakdown.tsx
  - carousel-maker-ui/src/utils/insightsHelpers.ts
  - carousel-maker-ui/src/services/threadsApi.ts
  - insta-api/src/main/java/com/instaworkflow/api/controller/AnalyticsController.java
  - insta-api/src/main/java/com/instaworkflow/api/service/AnalyticsService.java
after: []
refined: true
hitl: false
risk: low
---

# Threads Insights UI (/insights)

## Description

Exposes the already-shipped `insta-api` Threads analytics filters (`?platform=INSTAGRAM|THREADS|ALL` and `?threadsAccountId=<uuid>`) on `/insights`.

- **API layer (`instaApi.ts`):** Extend `AnalyticsPostRow` and analytics fetch helpers with optional `platform` and `threadsAccountId`, plus client-side validation rejecting conflicting account/platform combinations.
- **Filter controls (`InsightsPage.tsx`):** Add an `Instagram` | `Threads` | `All` platform selector (defaulting to `Instagram`), swap account pills to Threads accounts on `Threads`, hide account pills on `All`, and keep query keys isolated.
- **Rendering (`InsightsPostExplorer.tsx`, `InsightsFormatBreakdown.tsx`, `insightsHelpers.ts`):** Show `THREADS` badges and `threadsMediaId`/Threads handle attribution, search across `threadsMediaId`, and label the `THREADS` format bucket cleanly.

## Requirements

- **REQ-01 — Platform & Threads account API client:** `instaApi.ts` (`fetchAnalyticsSummary`, `fetchAnalyticsPosts`, `fetchAnalyticsTrends`) shall accept optional `platform` (`'INSTAGRAM' | 'THREADS' | 'ALL'`) and `threadsAccountId`, serialize them only when provided, parse optional `platform`, `threadsAccountId`, and `threadsMediaId` on `AnalyticsPostRow`, and throw `InstaApiError` (`VALIDATION`) if `instagramAccountId` and `threadsAccountId` are combined or mismatched with `platform`.
- **REQ-02 — `/insights` platform switcher & account scoping (OKR-1):** `InsightsPage.tsx` shall provide an `Instagram` | `Threads` | `All` platform `SegmentedControl` defaulting to `INSTAGRAM`, reset account filters cleanly on platform switch, show Threads account filter pills (via `THREADS_ACCOUNTS_QUERY_KEY`) on `THREADS`, hide account pills on `ALL`, and include `platform` and active account ID in the React Query keys for summary, posts, and trends.
- **REQ-03 — `THREADS` row/format rendering & graceful empty states (OKR-1):** `InsightsPostExplorer.tsx`, `InsightsFormatBreakdown.tsx`, and `insightsHelpers.ts` shall display a `THREADS` platform badge, render `threadsMediaId` and Threads account handle when available, include `threadsMediaId` in search matching, support `THREADS` in `ANALYTICS_MEDIA_FORMAT_OPTIONS` and `formatMediaFormatLabel`, and keep empty/collect copy accurate across platforms without changing Instagram-only behavior.

## Invariants & Boundaries

- Binding invariants: `INV-1` (legacy analytics compatibility), `INV-5` (independent publish lifecycle & secrets)
- Must not change: `insta-api` analytics backend endpoints, calculation formulas, or unscoped `INSTAGRAM` defaults.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| REQ-01 | `fetchAnalyticsSummary/Posts/Trends` with `platform: 'THREADS'`, `threadsAccountId: 't-1'` | Query string contains `platform=THREADS&threadsAccountId=t-1` and omits `instagramAccountId` | Unit test (`carousel-maker-ui/tests/insights.test.ts` or existing test suite) |
| REQ-01 | Conflicting `instagramAccountId` + `threadsAccountId` or `instagramAccountId` + `platform: 'THREADS'` | Rejects with `InstaApiError` (`code: 'VALIDATION'`) before network fetch | Unit test |
| REQ-02 | Switching platform `Instagram` → `Threads` → `All` | Resets account filter cleanly, switches query keys, never passes conflicting IDs | Typecheck + unit helper tests + UI inspection |
| REQ-03 | `THREADS` post row with `threadsMediaId` and `formatMetrics.THREADS` | Renders `THREADS` badge, Threads handle, `threadsMediaId` on orphan/search, and `Threads` format label | Unit tests + build |

Verify: Run `npm test`, `npm run typecheck`, `npm run lint`, and `npm run build` in `carousel-maker-ui`.

## References

- parent — _bmad-output/epic-threads-insights-and-crosspost/epic-threads-insights-and-crosspost.md
- design — carousel-maker-ui/DESIGN.md
