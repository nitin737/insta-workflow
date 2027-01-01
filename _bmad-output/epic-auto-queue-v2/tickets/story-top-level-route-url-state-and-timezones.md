---
id: 2
type: story
title: "Top-level /auto-queue route, URL state, and multi-timezone controls"
parent: "epic-auto-queue-v2"
covers: ["REQ-06", "REQ-07", "REQ-08"]
okrs: ["OKR-2", "OKR-3"]
invariants: ["INV-3", "INV-5"]
context:
  - carousel-maker-ui/src/AppRouter.tsx
  - carousel-maker-ui/src/pages/AutoGeneratorPage.tsx
  - carousel-maker-ui/src/utils/queueHelpers.ts
  - carousel-maker-ui/src/utils/autoQueueHelpers.ts
  - carousel-maker-ui/src/components/auto-queue/ScheduleEditorTab.tsx
  - carousel-maker-ui/src/components/auto-queue/BroadcastGrid.tsx
  - carousel-maker-ui/tests/autoQueueHelpers.test.ts
  - _bmad-output/epic-auto-queue-v2/ux-auto-queue-v2.md
after: [1]
refined: true
hitl: false
risk: medium
---

# Story 2: Top-level `/auto-queue` route, URL state, and multi-timezone controls

## Description

Flatten navigation by promoting Daily Auto-Queue from a nested tab inside `/auto` to its own top-level `/auto-queue` route, persist view state in URL query params, and eliminate all hardcoded `Asia/Kolkata` / `"IST"` assumptions in favor of each schedule's actual `timezone`.

## Requirements

- **REQ-06 (OKR-2, INV-3) — Top-level `/auto-queue` route & URL state:**
  - Add `/auto-queue` (`AutoQueuePage.tsx`) to `AppRouter.tsx` top nav (`Auto-Queue`) and add `'/auto-queue': '/#/auto-queue'`, `'/auto-queue/': '/#/auto-queue'` to `HASH_ROUTE_MAP` in `carousel-maker-ui/src/utils/queueHelpers.ts`.
  - Remove the nested `Manual Generator | Daily Auto-Queue` mode switch from `AutoGeneratorPage.tsx`; keep a compact link `"Manage daily schedule in Auto-Queue →"` if helpful.
  - Redirect `/auto?tab=auto-queue` → `/auto-queue` (`replace: true`) preserving any extra query params.
  - Sync `tab` (`inbox|backlog|schedule`), `layout` (`desk|grid`), `account` (`ALL|<uuid>`), and `slot` (`<uuid>`) to URL search params cleanly so browser Back/Forward and bookmarks work.
  - Wrap the top nav responsively at `<= 768px` / `390px` so the `Accounts` button never clips.
- **REQ-07 (OKR-3) — Dynamic per-schedule timezone rendering:**
  - Stop passing `DEFAULT_AUTO_QUEUE_TIMEZONE` blindly for fetching/formatting when viewing an account or schedule with a different `timezone`.
  - Derive display timezone for each slot from its parent schedule's `timezone` (fallback `DEFAULT_AUTO_QUEUE_TIMEZONE` when absent) and show the dynamic zone short label (e.g., `IST`, `EST`, `EDT`, `UTC`, `GMT+...`) in KPI labels, day headers, review headers, and `Approve for {time} {zone}` buttons.
  - Keep secondary browser-local time (`your time: …`) whenever browser timezone differs from schedule timezone.
  - Replace hardcoded `"Night-before @ 20:00"` in Broadcast Grid corner with the single schedule's `{generateAtTime} {zoneShort}` when filtered to 1 schedule, or `"Per-account runs"` when multiple schedules differ.
- **REQ-08 (OKR-3) — Structured timezone & slot-time controls:**
  - Replace raw text `aq-timezone-input` with a searchable/selectable IANA timezone control (using `Intl.supportedValuesOf('timeZone')` with safe fallback curated list) + live `"Current time in zone"` / UTC offset preview.
  - Replace comma-separated `aq-slot-times-input` with interactive `HH:mm` time chips (add via `<input type="time">` + `Add`, remove via `×`, deduplicated & sorted, max 6 matching `AutoQueueService.MAX_SLOT_TIMES`).

## Invariants & Boundaries

- Binding invariants: `INV-3`, `INV-5`.
- Must not change: backend `AutoQueueSchedule.timezone` validation or `AutoQueueService.MAX_SLOT_TIMES = 6`.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| REQ-06 | Navigate to `#/auto?tab=auto-queue` | Redirects to `#/auto-queue` with `replace: true` | Manual smoke + unit test |
| REQ-06 | `normalizeHashRoutePath('/auto-queue', '')` | Returns `'/#' + '/auto-queue'` (`'/#/auto-queue'`) | `tests/queueHelpers.test.ts` |
| REQ-07 | Schedule saved with `America/New_York` | Slots, headers, KPI, and Approve button show `EST`/`EDT` (zero `"IST"` leak) | `tests/autoQueueHelpers.test.ts` + manual smoke |
| REQ-07 | 2 schedules with `20:00` and `21:30` | Grid corner shows `"Per-account runs"` | Manual smoke |
| REQ-08 | Add/remove time chips up to 6 | Sorted unique list; 7th blocked inline; save persists identically | Manual smoke + unit test |
