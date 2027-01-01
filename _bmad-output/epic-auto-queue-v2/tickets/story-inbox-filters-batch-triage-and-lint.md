---
id: 3
type: story
title: "Inbox filters, date windowing, batch triage, and pre-publish lint"
parent: "epic-auto-queue-v2"
covers: ["REQ-09", "REQ-10", "REQ-11", "REQ-12"]
okrs: ["OKR-2"]
invariants: ["INV-1", "INV-5"]
context:
  - carousel-maker-ui/src/utils/publishLinter.ts
  - carousel-maker-ui/src/utils/autoQueueHelpers.ts
  - carousel-maker-ui/src/services/autoQueueApi.ts
  - carousel-maker-ui/src/components/auto-queue/InboxFiltersBar.tsx
  - carousel-maker-ui/src/components/auto-queue/ReviewDesk.tsx
  - carousel-maker-ui/src/components/auto-queue/BroadcastGrid.tsx
  - carousel-maker-ui/src/components/auto-queue/SlotReviewPane.tsx
  - carousel-maker-ui/tests/autoQueueHelpers.test.ts
  - _bmad-output/epic-auto-queue-v2/ux-auto-queue-v2.md
after: [1]
refined: true
hitl: false
risk: medium
---

# Story 3: Inbox filters, date windowing, batch triage, and pre-publish lint

## Description

Make multi-account daily triage fast by wiring date-window navigation (`from`/`to`/`tz`), client-side status/format/search filtering, non-blocking `publishLinter.ts` advisory badges inside the review pane, safe batch actions (`Approve Ready`, `Retry Failed`), and keyboard triage inside Broadcast Grid.

## Requirements

- **REQ-09 (OKR-2) — Date-window navigation:**
  - Replace hardcoded `Last 3d → Next 7d` pill with `‹ Prev`, `Today`, `Next ›` controls and window span selector (`10d` default `-3/+7`, `14d` `0/+14`), passing `from` (`YYYY-MM-DD`), `to` (`YYYY-MM-DD`), and `tz` to existing `GET /api/v1/auto-queue/slots`.
  - Persist `from`/`to` in URL query params (when Story 2 lands, wire directly; otherwise read from controller state).
  - Collapse past-date empty rows in Broadcast Grid behind a `"Show past empty slots"` toggle (default off).
- **REQ-10 (OKR-2) — Status, format, and search filters:**
  - Add status filter chips with live counts (`All`, `Awaiting`, `Overdue`, `Error`, `Approved`, `Published`, `Skipped`), deck format dropdown, and text search matching `topic`, `accountHandle`, or `pillar`.
  - Filtered-empty state shows `"Clear filters"` action (distinct from truly empty inbox onboarding).
- **REQ-11 (OKR-2, INV-1) — Pre-publish lint advisory chips:**
  - When a slot's `job.carouselJson` parses cleanly, run existing client-side `lintCarouselBeforePublish` (zero backend calls; `overflowBySlide: {}`) and render non-blocking advisory warning badges inside `SlotReviewPane` (e.g., caption length `> 2200`, hashtag limit `> 30`, code line count `> 10`, missing final CTA).
  - Gracefully skip linting if `carouselJson` is absent or malformed (never crash the review pane).
- **REQ-12 (OKR-2, INV-1) — Batch triage & Broadcast Grid keyboard nav:**
  - Add **`Approve Ready (N)`** button when `>= 2` **non-overdue `COMPLETED`** slots match current filters. Inline confirm strip explicitly states overdue, error, and already-approved slots are excluded. Execute sequentially, display progress (`X / N`), and summarize any partial failures without rolling back successes.
  - Add **`Retry Failed (N)`** when `>= 1` error/failed slots match current filters (`slotState === 'ERROR'` or `FAILED`/`PUBLISH_FAILED`), calling `regenerateAutoQueueSlot` with partial-failure reporting.
  - Enable `J`/`K`/`ArrowDown`/`ArrowUp` focus movement, `Enter` to open drawer, and `A` to approve focused `COMPLETED` slot in Broadcast Grid mode even when the drawer is closed.

## Invariants & Boundaries

- Binding invariants: `INV-1`, `INV-5`.
- `Approve Ready` must **never** include overdue `COMPLETED` slots (which publish immediately).
- Zero backend changes required.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| REQ-09 | Click `Next ›` / `Today` | Requests `GET /api/v1/auto-queue/slots?from=...&to=...&tz=...` with exact bounds | Unit test + network check |
| REQ-10 | Filter `Overdue` + search `"cobra"` | Only matching slots shown; counts stay accurate | `tests/autoQueueHelpers.test.ts` |
| REQ-11 | Slot with 31 hashtags or 12-line snippet | Advisory warning badge shown; `Approve` remains enabled | Unit test + manual smoke |
| REQ-12 | Batch `Approve Ready` with mix of ready, overdue, error, and approved | Only non-overdue `COMPLETED` slots approved; partial failure reports failed slot cleanly | `tests/autoQueueHelpers.test.ts` + manual smoke |
| REQ-12 | Press `J` → `A` in Broadcast Grid | Moves focus highlight and approves focused `COMPLETED` slot | Manual smoke |
