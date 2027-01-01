---
epic: epic-auto-queue-v2
status: built
branch: main
baseline_revision: 2147e73 (with 7 pre-existing staged Auto-Queue v1/NPE files preserved)
interactive: false
review: medium
commit_mode: none (shared main working tree with pre-existing staged changes preserved uncommitted)
---

# Daily Auto-Queue v2 — Orchestrated Run Result

## Summary
- Ran **Story 1** first on `main`, then executed **Stories 2, 3, and 4 in parallel** on `main` using strictly disjoint file ownership.
- Completed **Wave 3 integration wiring** across `AutoQueuePage.tsx`, `useAutoQueueController.ts`, `AutoQueuePanel.tsx`, and `components/auto-queue/*`.
- Completed **medium-depth two-pass independent parent review** (2 parallel read-only reviewers) and resolved all **16 confirmed defects** in one consolidated fix pass.
- **Story 5** (`REQ-17`) remained deferred per `OQ-1`.
- Zero commits, branches, worktrees, Flyway migrations, or `window.confirm`/`window.alert` calls introduced.

## Story Status & Result Files

| ID | Story | Status | Result File |
| --- | --- | --- | --- |
| 1 | Auto-Queue safety guards, bug fixes, and modular split | built | [story-safety-guards-fixes-and-modular-split-result.md](tickets/story-safety-guards-fixes-and-modular-split-result.md) |
| 2 | Top-level `/auto-queue` route, URL state, and multi-timezone controls | built | [story-top-level-route-url-state-and-timezones-result.md](tickets/story-top-level-route-url-state-and-timezones-result.md) |
| 3 | Inbox filters, date windowing, batch triage, and pre-publish lint | built | [story-inbox-filters-batch-triage-and-lint-result.md](tickets/story-inbox-filters-batch-triage-and-lint-result.md) |
| 4 | Topic Backlog inline editing, priority reorder, and Gemini preview-before-save | built | [story-backlog-editing-priority-and-invent-preview-result.md](tickets/story-backlog-editing-priority-and-invent-preview-result.md) |
| 5 | Inline caption and hashtag editing on queued jobs | deferred | Deferred per `OQ-1` |

Wave 3 integration report: [wave-3-integration-result.md](wave-3-integration-result.md)  
Review fix report: [review-fixes-result.md](review-fixes-result.md)  
Follow-up polish report: [follow-up-fixes-result.md](follow-up-fixes-result.md)

## Verification & AC Proof

| Requirement / Invariant | Verified Evidence | Status |
| --- | --- | --- |
| **REQ-01 / INV-2** (`409` guards on `skipSlot`/`regenerateSlot`) | `AutoQueueService.ensureSlotCanBeModified` + `AutoQueueController` `409` mapping + UI disabled buttons/tooltips (`SlotReviewPane`, `BroadcastGrid`) + `PUBLISH_FAILED` disabled on `Invent Topic & Generate`; `AutoQueueServiceTests` **5/5** (`fastTest --offline` **233/233**) | PASS |
| **REQ-02** (dirty-safe `enabled` toggle) | Explicit `baselineSnapshot` + hydration guards + stale-account race guard (`hydratedAccountRef.current === accountId`); unit test PASS | PASS (live browser smoke `NOT VERIFIED`) |
| **REQ-03** (stable rotation step keys) | `RotationEditorEntry.id` with `crypto.randomUUID()` fallback, stripped before API payload; `key={entry.id}` in `ScheduleEditorTab.tsx` | PASS (live focus smoke `NOT VERIFIED`) |
| **REQ-04 / INV-5** (mobile sheet parity & `useDialogFocus`) | `ReviewDesk` reuses `SlotReviewPane` inside `aq-mobile-sheet` (desktop pane gated by `!isMobileViewport` to avoid duplicate DOM IDs); `useDialogFocus` wired on `aq-grid-drawer`, `aq-mobile-sheet`, and portaled `InventTopicsPreviewModal` | PASS (live `Tab`/`Escape` & `390×844` smoke `NOT VERIFIED`) |
| **REQ-05 / INV-5** (modular split & `DESIGN.md` parity) | `AutoQueuePanel.tsx` split into `useAutoQueueController.ts` + 9 `components/auto-queue/*` modules; `--aq-*` aliased to `--color-*`; `.aq-btn--danger` darkened to `#dc2626` (`>= 4.5:1`); derived `APPROVED · Scheduled*` badge + tooltip | PASS |
| **REQ-06 / INV-3** (`/auto-queue` route, legacy redirect, URL sync) | `HASH_ROUTE_MAP` `/auto-queue` + `/auto-queue/`; `AutoGeneratorPage` redirects `?tab=auto-queue` with `replace: true`; loop-free bidirectional URL sync with dirty-guard Back/Forward preservation; `queueHelpers` + `autoQueueTimezoneHelpers` **28/28** | PASS (live Back/Forward & `390px` nav smoke `NOT VERIFIED`) |
| **REQ-07** (dynamic per-schedule timezone labels) | Hardcoded `IST` / `Night-before @ 20:00` scan = **0 matches**; per-schedule `resolveSlotTimezone`, `getTimeZoneShortLabel`, `formatApproveButtonLabel`, `formatBroadcastGridCornerLabel` wired | PASS (live `America/New_York` network smoke `NOT VERIFIED`) |
| **REQ-08** (IANA timezone selector & time chips) | Searchable IANA control + live offset preview + invalid-zone save guard + sorted unique 6-cap `HH:mm` time chips | PASS (live UI smoke `NOT VERIFIED`) |
| **REQ-09** (date windowing & past-empty collapse) | `AutoQueueDateWindow` (`10d`/`14d`, Prev/Today/Next) wired into `fetchAutoQueueSlots({ from, to, tz })` and URL `from`/`to`; past-empty row collapse toggle in `BroadcastGrid` | PASS (live network smoke `NOT VERIFIED`) |
| **REQ-10** (status/format/search filters) | `InboxFiltersBar` with live counts, shared `isOverdueAwaitingSlot`, format dropdown, search, and distinct filtered-empty `"Clear filters"` state | PASS |
| **REQ-11 / INV-1** (pre-publish lint chips) | `getSlotPublishLintWarnings` calls `publishLinter.ts` with `overflowBySlide: {}`; non-blocking warning chips in `SlotReviewPane` | PASS |
| **REQ-12 / INV-1** (batch triage & grid keyboard nav) | `selectBatchApprovableSlots` strictly selects non-overdue `COMPLETED` only; `Retry Failed` + partial-failure summary + stale confirm reset; `BroadcastGrid` `J`/`K`/`Enter`/`A` with modal-open and `isErrorAutoQueueSlot` guards + nested button `e.target !== e.currentTarget` guard | PASS (live keyboard smoke `NOT VERIFIED`) |
| **REQ-13** (7-field `patchAutoQueueTopic`) | Full `PatchAutoQueueTopicPayload` + `patchAutoQueueTopicStatus` wrapper + `computeTopicOrderSwapPatches`; `autoQueueApi.test.ts` **6/6** | PASS |
| **REQ-14** (inline edit & priority reorder) | Inline row edit + `↑`/`↓` `sortOrder` swap with partial-failure `finally` query invalidation | PASS (live persistence smoke `NOT VERIFIED`) |
| **REQ-15 / INV-4** (`persist: false` Gemini preview modal) | Both backlog & `StockStrip` invent triggers pass `persist: false`, open portaled `InventTopicsPreviewModal`, keep open on `429`, guard stale responses via monotonic `inventRequestIdRef`, save only checked edited items on confirm | PASS (live `429`/cancel network smoke `NOT VERIFIED`) |
| **REQ-16** (Insights winning-pillar hint) | `useAutoQueueInsights` (`retry: false`, shared cache key, silent fail on error/0 samples) wired to `TopicBacklogTab`, `StockStrip`, and `ScheduleEditorTab` | PASS (live `500` smoke `NOT VERIFIED`) |

### Latest Executed Verification Commands
- `insta-api`: `.\gradlew.bat fastTest --offline` (unsandboxed due to sandbox lockfile denial on scoop Gradle dist) — **PASS (233/233, `AutoQueueServiceTests` 5/5)** *(unchanged since Story 1)*
- `carousel-maker-ui`:
  - `npm test` — **PASS (296/296, 78 suites)**
  - `npm run typecheck` — **PASS (0 errors)**
  - `npm run lint` — **PASS (0 warnings, 0 errors, 115 files)**
  - `npm run build` — **PASS (1.17s)**
  - Hardcoded `IST` / `Night-before @ 20:00` / `window.confirm` / `window.alert` scan — **0 matches**

## Review
- **Level:** `medium` (2 parallel fresh read-only two-pass reviewers: Reviewer A backend/orchestration/routing/contracts; Reviewer B UI/helpers/CSS/tests).
- **Outcome:** 16 confirmed defects (2 high, 8 medium, 6 low) fixed in one consolidated fix pass ([review-fixes-result.md](review-fixes-result.md)). Zero unresolved high/medium defects.
- **Follow-Up Polish Pass:** All minor polish follow-ups fixed ([follow-up-fixes-result.md](follow-up-fixes-result.md)), focused two-pass review run on the follow-up diff, and all 3 follow-up review findings fixed (dirty-guard tab focus drift, DST spring-forward gap matching `java.time.LocalDateTime.atZone`, and draft/error cleanup).

## Remaining Unverified Runtime Checks
- Live browser / Playwright smoke checks listed above (`1440×900` and `390×844`) remain `NOT VERIFIED`.
