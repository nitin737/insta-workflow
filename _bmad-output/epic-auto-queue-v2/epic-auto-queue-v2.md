---
id: epic-auto-queue-v2
type: epic
title: "Daily Auto-Queue v2 — Safe Triage, Multi-Timezone Control & Modular UX"
status: refined
owners:
  analyst: Mary (bmad-agent-analyst)
  pm: John (bmad-agent-pm)
  ux: Sally (bmad-agent-ux-designer)
  po: Sofia (bmad-agent-po)
  dev_handoff: Amelia (bmad-agent-dev)
sources:
  - carousel-maker-ui/src/components/AutoQueuePanel.tsx
  - carousel-maker-ui/src/styles/auto-queue.css
  - carousel-maker-ui/src/services/autoQueueApi.ts
  - carousel-maker-ui/src/utils/autoQueueHelpers.ts
  - carousel-maker-ui/src/pages/AutoGeneratorPage.tsx
  - carousel-maker-ui/src/AppRouter.tsx
  - carousel-maker-ui/src/utils/queueHelpers.ts
  - carousel-maker-ui/src/utils/publishLinter.ts
  - carousel-maker-ui/DESIGN.md
  - insta-api/src/main/java/com/instaworkflow/api/controller/AutoQueueController.java
  - insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java
  - insta-api/src/main/java/com/instaworkflow/api/service/AutoQueueService.java
  - insta-api/src/main/java/com/instaworkflow/api/dto/autoqueue/PatchAutoQueueTopicRequest.java
  - insta-api/src/main/java/com/instaworkflow/api/dto/autoqueue/InventTopicsRequest.java
  - docs/specs/automation_spec.md
  - docs/auto-queue-setup.md
---

# Daily Auto-Queue v2 — Epic Brief & Implementation Handoff

> **Status:** All open decisions (`OQ-1`–`OQ-3`) are **resolved**. **Stories 1–4 are finalized and ready for Amelia** (`bmad-agent-dev`). Story 5 is **deferred** per `OQ-1`. No source code has been modified.

---

## 1. Pre-Refinement Analysis Gate (Mary — Business Analyst)

### What We Verified Directly in Code (Facts vs. Assumptions)

| Area | Verified Fact | Impact on Refinement |
| --- | --- | --- |
| Spec vs. backend routes | `docs/specs/automation_spec.md` matches all 12 endpoints in `AutoQueueController.java`. | No spec drift blocking refinement. |
| **P0 Safety Gap** | `AutoQueueService.skipSlot` (L521–530) and `regenerateSlot` (L532–550) do **not** guard against linked `APPROVED`, `PUBLISHING`, or `PUBLISHED` jobs. Skipping an `APPROVED` slot leaves `PublisherScheduler` publishing it silently; regenerating clears `jobId` blindly. By contrast, `inventAndGenerateForSlot` (L556–562) already rejects active non-`FAILED` jobs. | **Must fix first** (Story 1, `409 Conflict` guard + unit tests). |
| **Zero-Backend Wins** | `PATCH /api/v1/auto-queue/topics/{topicId}` already accepts all 7 fields (`topic`, `pillar`, `tone`, `deckFormat`, `slideCount`, `status`, `sortOrder`). `POST /api/v1/auto-queue/topics/invent` already supports `persist: false`. `GET /api/v1/auto-queue/slots` already supports `from`, `to`, and `tz`. `publishLinter.ts` is pure client-side TypeScript. | Stories 2–4 ship major UX upgrades with **zero new backend endpoints or Flyway migrations**. |
| **True Backend Gaps** | (1) `GenerationController.java` has **no** `PATCH /api/v1/carousels/{jobId}` endpoint to edit captions/hashtags in place. (2) `AutoQueueSchedule` / `RotationEntry` / `AutoQueueSlot` have no `mediaFormat` field for `SINGLE_IMAGE` / `STORY` / `REEL`. | Inline caption editing is isolated as gated **Story 5** (`OQ-1`). Non-carousel rotation (`SINGLE_IMAGE`/`STORY`/`REEL`) is parked as a **follow-on epic** (`OQ-2`) so `video-renderer` concurrency (`=1`) and Flyway changes don't block this epic. |
| **UI State & A11y Defects** | (1) `handleQuickToggleEnabled` fires `PATCH /enabled` + `invalidateAll()`, which triggers the baseline `useEffect` (L308) and wipes unsaved schedule edits. (2) Mobile review sheet footer (`aq-mobile-sheet-foot`, L2902) omits `Regenerate`, `Skip`, and `Open in Queue`. (3) Rotation rows use `key={`${entry.deckFormat}-${idx}`}` (L2691). (4) Broadcast Grid corner hardcodes `Night-before @ 20:00` (L1778). (5) `aq-grid-drawer` (L2849) and `aq-mobile-sheet` lack `useDialogFocus` `Tab` traps. (6) `AutoQueuePanel.tsx` is 2,934 lines and `auto-queue.css` is 1,482 lines with a parallel `--aq-*` token set. | All concrete, unambiguous fixes folded into **Story 1**. |
| **Hardcoded Timezone** | `AutoQueuePanel.tsx` hardcodes `DEFAULT_AUTO_QUEUE_TIMEZONE` (`Asia/Kolkata` / `"IST"`) even though `AutoQueueSchedule.timezone` and `AutoQueueSlot.slotLabel` already carry per-account zones. `queueHelpers.ts` `HASH_ROUTE_MAP` (L114–116) does not yet list `/auto-queue`. | Scoped cleanly in **Story 2**. |

### Resolved Decisions (`OQ-1`–`OQ-3`, 2027-01-01)
1. **Caption editing (`OQ-1` — Resolved: Defer Story 5):** Keep **Reopen in Studio** + **Copy Caption** as the editing path for `epic-auto-queue-v2`. Defer `PATCH /api/v1/carousels/{jobId}/caption` until real review usage justifies adding backend sync logic across `jobs.caption`, `jobs.hashtags`, and `jobs.carousel_json`.
2. **Non-carousel auto-queue (`OQ-2` — Resolved: Separate Epic):** Keep `SINGLE_IMAGE` / `STORY` / `REEL` rotation in a follow-on epic (`epic-auto-queue-multiformat`) after a capacity check on Gemini quota, `video-renderer` single concurrency (`mem_limit: 2g`), and 50 MB Cloudinary uploads.
3. **Skip / regenerate on `APPROVED` jobs (`OQ-3` — Resolved: Hard Reject `409`):** `AutoQueueService.skipSlot` and `regenerateSlot` return `409 Conflict` for linked `APPROVED`, `PUBLISHING`, or `PUBLISHED` jobs (with guidance to manage/cancel in `/queue` first). No implicit "Unapprove & Skip" side effect.

---

## 2. Product Requirements & Scope (John — Product Manager)

### Goal & Measurable Outcomes

| OKR | Outcome | Concrete Signal |
| --- | --- | --- |
| **OKR-1** | Eliminate accidental silent publishes & lost edits on Daily Auto-Queue. | `skipSlot`/`regenerateSlot` return `409` on `APPROVED`/`PUBLISHING`/`PUBLISHED` jobs (unit-tested); toggling `enabled` preserves dirty schedule draft state; zero `window.confirm` dialogs. |
| **OKR-2** | Cut daily review & triage time across multi-account slots. | Top-level `/auto-queue` reachable in 1 click from workspace nav; status/format/search/date-window filtering live; `Approve Ready` batch action approves N non-overdue `COMPLETED` slots in 1 confirmation. |
| **OKR-3** | Support multi-timezone accounts truthfully. | 0 hardcoded `"IST"` / `Asia/Kolkata` labels when viewing a non-IST account schedule; Broadcast Grid corner dynamically reflects configured `generateAtTime`. |
| **OKR-4** | Prevent low-quality AI topics from clogging overnight queues and connect Insights signals. | Gemini **Invent Topics** defaults to `persist: false` review checklist; backlog supports inline edit & `sortOrder` priority; winning pillar hint surfaced from `GET /api/v1/analytics/summary`. |

### Explicit Non-Goals (Out of Scope for `epic-auto-queue-v2`)
- **No automatic overnight Gemini topic invention** (button-click only remains a hard invariant).
- **No `mediaFormat` (`SINGLE_IMAGE`, `STORY`, `REEL`) in Auto-Queue rotation** (parked for `epic-auto-queue-multiformat` after `OQ-2`).
- **No `auth-service` JWT resource-server wiring** (tracked separately; keep `/api/v1/auto-queue/*` private/localhost-only).
- **No changes to overnight fixed-rotation selection logic** (Insights recommendations are advisory hints only in this epic).
- **No `POST /api/v1/carousels/{jobId}/caption` unless `OQ-1` approves Story 5.**

### Binding Invariants
- **INV-1 (Human Approval Gate):** Every auto-generated job stops at `COMPLETED`. Batch approve only ever selects **non-overdue `COMPLETED`** slots (never overdue publish-now slots, `ERROR`, or `APPROVED`).
- **INV-2 (No Silent Divergence on Active Jobs):** `skipSlot` and `regenerateSlot` must never orphan or silently override an `APPROVED`, `PUBLISHING`, or `PUBLISHED` job (`409 Conflict`).
- **INV-3 (Backwards-Compatible Deep Links):** Existing `#/auto?tab=auto-queue` links must redirect cleanly to `#/auto-queue` (preserving query parameters where applicable).
- **INV-4 (Button-Click-Only Gemini):** `inventTopics` preview uses `persist: false`; nothing saves to the backlog until the user confirms selected items.
- **INV-5 (DESIGN.md Parity & Accessibility):** Reuse `src/index.css` semantic tokens, `useDialogFocus` on every drawer/sheet/modal, and keep raw `APPROVED` status visible whenever displaying the derived `Scheduled` label.

### Requirements Map
- **REQ-01 (OKR-1, INV-2):** `AutoQueueService.skipSlot` and `regenerateSlot` reject linked jobs in `APPROVED`, `PUBLISHING`, or `PUBLISHED` with `IllegalStateException` mapped to `409 Conflict` in `AutoQueueController`.
- **REQ-02 (OKR-1):** `handleQuickToggleEnabled` updates schedule enabled state without resetting unsaved edits to `brandKitId`, `timezone`, `slotTimesText`, `generateAtTime`, or `rotation`.
- **REQ-03 (OKR-1):** Rotation step rows use a stable client ID as React `key` (never index + `deckFormat`).
- **REQ-04 (OKR-1, INV-5):** Mobile review sheet exposes parity footer actions (`Regenerate`, `Skip`, `Open in Queue`, `Invent Topic & Generate`, `Approve`), and `aq-grid-drawer` / `aq-mobile-sheet` use `useDialogFocus`.
- **REQ-05 (OKR-1, INV-5):** Decompose `AutoQueuePanel.tsx` and `auto-queue.css` into focused feature components/hooks consuming `src/index.css` / `DESIGN.md` tokens, and clarify `APPROVED · Scheduled*` badge copy.
- **REQ-06 (OKR-2, INV-3):** Add top-level `/auto-queue` route in `AppRouter.tsx` and `HASH_ROUTE_MAP` in `queueHelpers.ts`, keeping `/auto?tab=auto-queue` redirect compatibility and syncing `tab`, `layout`, `account`, `slot`, and `from`/`to` URL params.
- **REQ-07 (OKR-3):** Replace hardcoded `DEFAULT_AUTO_QUEUE_TIMEZONE` / `"IST"` UI assumptions with per-schedule `timezone` (with browser-local secondary clock when different) and dynamic Broadcast Grid header schedule times.
- **REQ-08 (OKR-3):** Upgrade Schedule Editor `Timezone` to searchable IANA selector + live UTC preview and `Publish Slots` to add/remove time chips with inline validation.
- **REQ-09 (OKR-2):** Wire `from`/`to`/`tz` window navigation (`Prev` / `Today` / `Next` + `10d` / `14d` window) to existing `GET /api/v1/auto-queue/slots`.
- **REQ-10 (OKR-2):** Add client-side status filter chips (`All`, `Awaiting`, `Overdue`, `Error`, `Approved`, `Published`, `Skipped`), deck format filter, and topic/handle search.
- **REQ-11 (OKR-2, INV-1):** Add client-side `publishLinter.ts` advisory badges inside Slot Review Pane (zero backend calls) plus direct `Reopen in Studio` / `Repurpose…` handoff cues.
- **REQ-12 (OKR-2, INV-1):** Add batch actions (`Approve Ready` for non-overdue `COMPLETED` slots with count confirmation, `Retry Failed`) reporting partial failures cleanly, plus `J`/`K`/`Enter`/`A` keyboard navigation in Broadcast Grid mode.
- **REQ-13 (OKR-4):** Extend `autoQueueApi.ts` `patchAutoQueueTopic` to support all 7 `PatchAutoQueueTopicRequest` fields (`topic`, `pillar`, `tone`, `deckFormat`, `slideCount`, `status`, `sortOrder`).
- **REQ-14 (OKR-4):** Support inline editing and ↑/↓ priority reordering (`sortOrder`) in Topic Backlog.
- **REQ-15 (OKR-4, INV-4):** Switch Gemini **Invent Topics** flow to `persist: false` preview modal (`useDialogFocus`) with checkboxes + inline title edit before saving selected topics via `POST /api/v1/auto-queue/topics`.
- **REQ-16 (OKR-4):** Fetch `GET /api/v1/analytics/summary` (best-effort, non-blocking) to show a "Recommended pillar" advisory badge inside Topic Backlog and Schedule Rotation.
- **REQ-17 (Gated on OQ-1):** Inline caption & hashtag editor in Slot Review Pane backed by `PATCH /api/v1/carousels/{jobId}/caption`.

---

## 3. Dependency-Ordered Backlog (Sofia — Product Owner)

| ID | Story | Risk | After | HitL | Refined |
| --- | --- | --- | --- | --- | --- |
| 1 | [Safety guards, bug fixes & modular split](tickets/story-safety-guards-fixes-and-modular-split.md) | high | — | false | true |
| 2 | [Top-level `/auto-queue` IA, URL state & multi-timezone editor](tickets/story-top-level-route-url-state-and-timezones.md) | medium | 1 | false | true |
| 3 | [Inbox filtering, date windowing, batch triage & pre-publish lint](tickets/story-inbox-filters-batch-triage-and-lint.md) | medium | 1 | false | true |
| 4 | [Topic Backlog editing, priority reorder & Gemini preview-before-save](tickets/story-backlog-editing-priority-and-invent-preview.md) | low | 1 | false | true |
| 5 | [Inline caption & hashtag editing in Review Pane (deferred)](tickets/story-inline-caption-editing-gated.md) | medium | 2, 3 | false | false |

> **Parallel execution tip for Amelia:** Start with **Story 1**. Once Story 1 merges, **Stories 2, 3, and 4** can run independently (only coordinate shared props in the new `src/components/auto-queue/` folder). **Story 5** is deferred per `OQ-1`.

## 4. Verification Baseline (All Stories)
- `insta-api`: `.\gradlew.bat fastTest --offline` (Story 1 & Story 5)
- `carousel-maker-ui`: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`
- Manual smoke / Playwright at `1440×900` and `390×844` confirming zero console errors, `Tab`/`Escape` focus trap in drawer/sheet/modal, and `prefers-reduced-motion`.
