---
id: 1
type: story
title: "Auto-Queue safety guards, bug fixes, and modular split"
parent: "epic-auto-queue-v2"
covers: ["REQ-01", "REQ-02", "REQ-03", "REQ-04", "REQ-05"]
okrs: ["OKR-1"]
invariants: ["INV-1", "INV-2", "INV-5"]
context:
  - insta-api/src/main/java/com/instaworkflow/api/service/AutoQueueService.java
  - insta-api/src/main/java/com/instaworkflow/api/controller/AutoQueueController.java
  - insta-api/src/test/java/com/instaworkflow/api/AutoQueueServiceTests.java
  - carousel-maker-ui/src/components/AutoQueuePanel.tsx
  - carousel-maker-ui/src/styles/auto-queue.css
  - carousel-maker-ui/src/hooks/useDialogFocus.ts
  - carousel-maker-ui/src/index.css
  - carousel-maker-ui/DESIGN.md
  - _bmad-output/epic-auto-queue-v2/ux-auto-queue-v2.md
after: []
refined: true
hitl: false
risk: high
---

# Story 1: Auto-Queue safety guards, bug fixes, and modular split

## Description

Close the verified `skipSlot`/`regenerateSlot` safety gap in `insta-api`, fix the known state/a11y/mobile parity bugs in `AutoQueuePanel.tsx`, align badges and tokens with `DESIGN.md`, and decompose the 2,934-line component into clean modules so Stories 2–4 build safely in parallel.

## Requirements

- **REQ-01 (OKR-1, INV-2) — Active-job guard on `skipSlot` & `regenerateSlot`:**
  - In `AutoQueueService.skipSlot(slotId)` and `AutoQueueService.regenerateSlot(slotId)`, if `slot.getJobId() != null`, look up the linked `Job`.
  - Reject with `IllegalStateException` (naming the job status and guiding the user to cancel/manage it in Queue first) when `status` is `APPROVED`, `PUBLISHING`, or `PUBLISHED`.
  - Map `IllegalStateException` to `409 Conflict` in `AutoQueueController.skipSlot` and `AutoQueueController.regenerateSlot` (matching `inventAndGenerateForSlot`).
  - Keep `COMPLETED` and `FAILED` / `PUBLISH_FAILED` jobs skippable/regeneratable.
  - Disable `Skip` and `Regenerate` buttons in the UI when the linked job is `APPROVED`, `PUBLISHING`, or `PUBLISHED`, with a clear tooltip.
- **REQ-02 (OKR-1) — Dirty-safe `enabled` toggle:**
  - Clicking **Auto-Queue Enabled** (`handleQuickToggleEnabled`) calls `PATCH /enabled` and updates only the baseline `enabled` boolean in local state (e.g., via targeted React Query cache update or separate `baselineSchedule.enabled` ref), so unsaved edits to `brandKitId`, `timezone`, `slotTimesText`, `generateAtTime`, or `rotation` are never wiped.
- **REQ-03 (OKR-1) — Stable rotation step keys:**
  - Assign a stable client-side `id` (e.g., `crypto.randomUUID()` fallback counter) to each rotation row in editor state so `↑`/`↓` reordering never mixes DOM focus or input values.
- **REQ-04 (OKR-1, INV-5) — Mobile sheet parity & `useDialogFocus`:**
  - Expose `Regenerate`, `Skip` (inline confirm), `Open in Queue`, `Invent Topic & Generate`, and `Approve` inside `aq-mobile-sheet` (reusing `SlotReviewPane` footer).
  - Replace manual focus/Escape handling on `aq-grid-drawer` and `aq-mobile-sheet` with `carousel-maker-ui/src/hooks/useDialogFocus.ts` so `Tab` traps cleanly and focus restores to the opener.
- **REQ-05 (OKR-1, INV-5) — Modular decomposition & `DESIGN.md` parity:**
  - Split `AutoQueuePanel.tsx` into `src/hooks/useAutoQueueController.ts` and `src/components/auto-queue/*` (`StockStrip`, `ReviewDesk`, `BroadcastGrid`, `SlotReviewPane`, `TopicBacklogTab`, `ScheduleEditorTab`, `AutoQueueToolbar`) per `ux-auto-queue-v2.md`.
  - Keep `AutoQueuePanel.tsx` as a thin compatibility wrapper until Story 2 promotes `/auto-queue`.
  - Replace duplicated hex colors in `auto-queue.css` `--aq-*` variables with `src/index.css` semantic variables (`--color-*`) where present (add missing `shell-*` / `status-*` aliases only if safe without breaking other pages).
  - Update derived-scheduled badge label to clarify raw `APPROVED` status (`APPROVED · Scheduled*` or `APPROVED` + purple `Scheduled*` chip) matching `DESIGN.md`.

## Invariants & Boundaries

- Binding invariants: `INV-1`, `INV-2`, `INV-5`.
- Must not change: DB schema (zero Flyway migrations), overnight scheduler timing, or existing `AutoQueueController` URL paths.
- Keep zero `window.confirm` / `window.alert` calls.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| REQ-01 | `POST /slots/{id}/skip` when job is `APPROVED`/`PUBLISHING`/`PUBLISHED` | `409 Conflict`, slot state unchanged | `AutoQueueServiceTests` (`fastTest --offline`) |
| REQ-01 | `POST /slots/{id}/regenerate` when job is `APPROVED`/`PUBLISHING`/`PUBLISHED` | `409 Conflict`, `jobId` preserved | `AutoQueueServiceTests` (`fastTest --offline`) |
| REQ-01 | `POST /slots/{id}/skip` or `regenerate` when job is `COMPLETED` or `FAILED` | Succeeds (`200`/`202`) | `AutoQueueServiceTests` (`fastTest --offline`) |
| REQ-02 | Edit `rotation`, click `Enabled` toggle | Dirty badge stays visible; edited `rotation` survives refetch | Manual smoke + unit test |
| REQ-03 | Focus step #2 pillar input, reorder step #2 up | Focus/value moves cleanly with row | Manual smoke |
| REQ-04 | Open Broadcast Grid drawer or mobile sheet (`390×844`) | `Tab` loops inside dialog; `Escape` closes and restores focus; mobile sheet shows `Skip`/`Regenerate`/`Open in Queue` | Manual Playwright / browser check |
| REQ-05 | Build & lint after split | All existing `autoQueueApi.test.ts` & `autoQueueHelpers.test.ts` pass | `npm test && npm run typecheck && npm run lint && npm run build` |
