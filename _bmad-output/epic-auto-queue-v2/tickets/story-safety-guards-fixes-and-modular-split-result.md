# Story 1 Result: Auto-Queue Safety Guards, Bug Fixes, and Modular Split

- **Ticket:** [story-safety-guards-fixes-and-modular-split.md](story-safety-guards-fixes-and-modular-split.md)
- **Status:** Implemented and verified (automated unit/integration/build checks green; manual browser/Playwright smoke checks listed under **Not Verified**)
- **Branch/Commit:** Directly on current working tree (`main`), preserving all existing staged edits; no commits/branches/worktrees created.

---

## Summary of Changes (`REQ-01`..`REQ-05`)

1. **REQ-01 — Active-job guard on `skipSlot` & `regenerateSlot`:**
   - Added `AutoQueueService.ensureSlotCanBeModified(slotId, slot, actionVerb)` checking `jobRepository.findById(slot.getJobId())` and throwing `IllegalStateException` (naming the job status and guiding the user to manage/cancel it in Publish Queue) when status is `APPROVED`, `PUBLISHING`, or `PUBLISHED`.
   - Kept `COMPLETED`, `FAILED`, and `PUBLISH_FAILED` jobs skippable and regeneratable.
   - Mapped `IllegalStateException` to `409 Conflict` (`Map.of("error", message)` via `errorBody(ex)`) in both `AutoQueueController.skipSlot` and `AutoQueueController.regenerateSlot`, matching `inventAndGenerateSlot`.
   - Added `BLOCKING_JOB_STATUSES_FOR_SLOT_MUTATION`, `isSlotActionBlockedByJobStatus`, and `getSlotMutationBlockedReason` in `autoQueueHelpers.ts` and disabled `Skip`/`Regenerate`/`Retry` buttons with explanatory `title` tooltips in `SlotReviewPane.tsx` and `BroadcastGrid.tsx`.
   - Added unit + MockMvc `409` tests in `AutoQueueServiceTests.java` covering all 3 blocked statuses and all 3 mutable statuses, plus helper tests in `autoQueueHelpers.test.ts`.

2. **REQ-02 — Dirty-safe `enabled` toggle:**
   - Replaced the unconditional `baselineSchedule` reset `useEffect` in `useAutoQueueController.ts` with an explicit `baselineSnapshot` React state and `hydratedAccountRef` / `hydratedScheduleIdRef` hydration guards.
   - `handleQuickToggleEnabled` optimistically updates only `enabled` in draft, `baselineSnapshot`, and the React Query `AUTO_QUEUE_SCHEDULES_KEY` cache (via `applyBaselineEnabledToggle` and `applyEnabledToggleToScheduleList`), then patches the returned schedule back into cache without triggering a full schedule refetch/wipe. On error, all three roll back.
   - Added unit test confirming dirty flag and unsaved `generateAtTime`/`rotation` edits survive an `enabled` toggle.

3. **REQ-03 — Stable rotation step keys:**
   - Added `RotationEditorEntry`, `createRotationEntryId` (`crypto.randomUUID()` with counter fallback), `toRotationEditorEntries`, and `stripRotationEditorIds` in `autoQueueHelpers.ts`.
   - `useAutoQueueController.ts` stores `RotationEditorEntry[]`, preserves `id` on edits/reordering, and strips `id` before calling `upsertAutoQueueSchedule`.
   - `ScheduleEditorTab.tsx` keys each row with `key={entry.id}` instead of index/format composite keys.

4. **REQ-04 — Mobile sheet parity & `useDialogFocus`:**
   - `ReviewDesk.tsx` now reuses `SlotReviewPane` (with `hideKbdHint` and `onAfterApprove={onCloseMobileSheet}`) inside `aq-mobile-sheet`, giving mobile users full footer action parity (`Open in Queue`, `Invent Topic & Generate`, `Regenerate`, `Skip` with inline confirm, and `Approve`).
   - Both `aq-mobile-sheet` (`ReviewDesk.tsx`) and `aq-grid-drawer` (`BroadcastGrid.tsx`) now use `useDialogFocus` (`role="dialog"`, `aria-modal="true"`, `tabIndex={-1}`, `Tab` trap, `Escape` close, and focus restoration to trigger).
   - Removed manual focus-on-open `useEffect`s and the manual `Escape` branch from keyboard triage inside `useAutoQueueController.ts`.
   - Added sticky footer support for `.aq-mobile-sheet-body .aq-review-footer` in `auto-queue.css`.

5. **REQ-05 — Modular decomposition & `DESIGN.md` parity:**
   - Split the 2,934-line `AutoQueuePanel.tsx` into `useAutoQueueController.ts` + 7 components under `src/components/auto-queue/`, reducing `AutoQueuePanel.tsx` to a 400-line compatibility wrapper.
   - Updated `.auto-mode-switch` and `.aq-workspace` `--aq-*` variables (plus `.aq-btn--danger`) in `auto-queue.css` to alias `src/index.css` semantic tokens (`--color-*`, `--font-*`).
   - Updated derived-scheduled badge logic (`isDerivedScheduledJob`, `DERIVED_SCHEDULED_TOOLTIP`) in `SlotBadge`:
     - Default (`ReviewDesk`, `SlotReviewPane`, drawer, mobile sheet): **`APPROVED · Scheduled*`** pill with `title="Derived: raw status is APPROVED with scheduledAt set."`
     - Compact (`BroadcastGrid` cell): `APPROVED` (`aq-badge--info`) + `Scheduled*` (`aq-badge--sched`) chip pair inside `.aq-badge-group` with the same tooltip.
     - Plain `APPROVED` (without `scheduledAt`) renders as `APPROVED` (`aq-badge--info`).
     - Updated KPI label in `ReviewDesk` & `BroadcastGrid` to `Approved · Sched*`.

---

## Changed & Created Files

### Modified Files
- `insta-api/src/main/java/com/instaworkflow/api/service/AutoQueueService.java`
- `insta-api/src/main/java/com/instaworkflow/api/controller/AutoQueueController.java`
- `insta-api/src/test/java/com/instaworkflow/api/AutoQueueServiceTests.java`
- `carousel-maker-ui/src/components/AutoQueuePanel.tsx` (now 400-line compatibility wrapper)
- `carousel-maker-ui/src/styles/auto-queue.css`
- `carousel-maker-ui/src/utils/autoQueueHelpers.ts`
- `carousel-maker-ui/tests/autoQueueHelpers.test.ts`

### Created Files
- `carousel-maker-ui/src/hooks/useAutoQueueController.ts`
- `carousel-maker-ui/src/components/auto-queue/AutoQueueToolbar.tsx`
- `carousel-maker-ui/src/components/auto-queue/StockStrip.tsx`
- `carousel-maker-ui/src/components/auto-queue/ReviewDesk.tsx`
- `carousel-maker-ui/src/components/auto-queue/BroadcastGrid.tsx`
- `carousel-maker-ui/src/components/auto-queue/SlotReviewPane.tsx`
- `carousel-maker-ui/src/components/auto-queue/TopicBacklogTab.tsx`
- `carousel-maker-ui/src/components/auto-queue/ScheduleEditorTab.tsx`

*(Zero Flyway migrations, zero changes to `AutoQueueController` URL paths, zero changes to overnight scheduler timing, zero `window.confirm(` / `window.alert(` calls.)*

---

## Exported Interfaces (Contract for Stories 2–4)

### `src/hooks/useAutoQueueController.ts`
- Constants: `AUTO_QUEUE_SCHEDULES_KEY`, `AUTO_QUEUE_SLOTS_KEY`, `AUTO_QUEUE_TOPICS_KEY`, `AUTO_QUEUE_STOCK_TOPICS_KEY`, `AUTO_QUEUE_TONE_CHOICES`
- Types:
  - `AutoQueueSubTab = 'inbox' | 'backlog' | 'schedule'`
  - `AutoQueuePendingNav = { type: 'tab'; value: AutoQueueSubTab } | { type: 'acct'; value: string } | { type: 'schedule-acct'; value: string }`
  - `UseAutoQueueControllerOptions = { initialSubTab?: AutoQueueSubTab; initialLayout?: AutoQueueInboxLayout }`
  - `AutoQueueController = ReturnType<typeof useAutoQueueController>`
- Hook: `useAutoQueueController(options?: UseAutoQueueControllerOptions)` returning:
  - Context/maps: `accounts`, `openAccountsModal`, `browserTimeZone`, `accountById`, `scheduleByAccountId`, `brandKitNameById`, `compatibleBrandKits`, `visibleAccounts`
  - Queries/collections: `schedulesQuery`, `slotsQuery`, `topicsQuery`, `schedules`, `slots`, `topics`, `broadcastRows`, `slotsByDay`, `stockCounts`, `lowFormats`, `firstLowFormat`, `activeSchedule`, `selectedSlot`
  - Metrics: `awaitingCount`, `overdueCount`, `scheduledApprovedCount`, `blockedCount`, `inFlightCount`, `enabledSchedulesCount`
  - Navigation/layout: `subTab`, `inboxLayout`, `isMobileViewport`, `mobileSheetOpen`, `gridDrawerOpen`, `requestSubTab`, `setInboxLayoutSafely`, `requestSelectAccount`, `requestOpenAccountSchedule`, `pendingNav`, `discardAndProceed`, `cancelPendingNav`, `jumpToBacklog`, `selectDeskSlot`, `openGridSlotDrawer`, `closeGridDrawer`, `closeMobileSheet`
  - Filters/selection: `selectedAccountId`, `slotFilterAccount`, `setSlotFilterAccount`, `selectedSlotId`, `slideIdx`, `setSlideIdx`, `topicStatusFilter`, `setTopicStatusFilter`, `topicFormatFilter`, `setTopicFormatFilter`
  - Schedule editor: `enabled`, `brandKitId`, `setBrandKitId`, `timezone`, `setTimezone`, `slotTimesText`, `setSlotTimesText`, `generateAtTime`, `setGenerateAtTime`, `rotation: RotationEditorEntry[]`, `schedDirty`, `isSavingSchedule`, `handleSaveSchedule`, `handleQuickToggleEnabled`, `addRotationStep`, `updateRotation`, `moveRotation`, `removeRotation`
  - Backlog/Gemini: `bulkTopicsText`, `setBulkTopicsText`, `newTopicFormat`, `setNewTopicFormat`, `newTopicPillar`, `setNewTopicPillar`, `newTopicTone`, `setNewTopicTone`, `newTopicSlideCount`, `setNewTopicSlideCount`, `newTopicAccountScope`, `setNewTopicAccountScope`, `inventCount`, `setInventCount`, `isAddingTopics`, `isInventingTopics`, `handleAddTopics`, `handleInventTopics`, `handleRestoreTopic`, `handleDeleteTopic`
  - Slot/toolbar actions: `isTriggering`, `busyTriggerCells`, `busySlotIds`, `copiedSlotId`, `canTriggerSelectedAccount`, `useMultiRunAll`, `canRunToolbarTrigger`, `runSlotAction`, `handleTriggerTomorrow`, `handleRunAllTomorrow`, `handleTriggerAccountForDate`, `handleCopyCaption`
  - Confirms/feedback: `confirmSkipSlotId`, `setConfirmSkipSlotId`, `confirmDeleteTopicId`, `setConfirmDeleteTopicId`, `feedbackError`, `feedbackErrorCode`, `feedbackQuotaMeta`, `retryCountdownSeconds`, `quotaBannerActive`, `isQuotaBlocked`, `feedbackNotice`, `dismissError`, `dismissNotice`, `reportError`, `invalidateAll`

### `src/components/auto-queue/*`
- `AutoQueueToolbar.tsx`: `export interface AutoQueueToolbarProps` (includes optional `hideSubTabs?: boolean` so Story 2 `AutoQueuePage` can hoist tabs cleanly).
- `StockStrip.tsx`: `export interface StockStripProps` (`stockCounts`, `firstLowFormat`, `isInventingTopics`, `isQuotaBlocked`, `retryCountdownSeconds`, `onJumpToBacklog`, `onInventLowFormat`, `extraClassName?`, `showManageButton?`).
- `SlotReviewPane.tsx`:
  - `export interface SlotBadgeProps { slot: AutoQueueSlot; compact?: boolean }` (`export function SlotBadge`)
  - `export interface SlotReviewPaneProps` (supports `onAfterApprove?`, `hideKbdHint?`, `className?`)
- `ReviewDesk.tsx`: `export interface ReviewDeskDayGroup`, `export interface ReviewDeskProps` (owns desktop `SlotReviewPane` + `aq-mobile-sheet` with `useDialogFocus`).
- `BroadcastGrid.tsx`: `export interface BroadcastGridProps` (owns matrix + `aq-grid-drawer` with `useDialogFocus`).
- `TopicBacklogTab.tsx`: `export interface TopicBacklogTabProps`.
- `ScheduleEditorTab.tsx`: `export interface ScheduleEditorTabProps` (`rotation: readonly RotationEditorEntry[]`).
- `AutoQueuePanel.tsx`: `export type AutoQueuePanelProps = UseAutoQueueControllerOptions`.

### New Helpers in `src/utils/autoQueueHelpers.ts`
- `RotationEditorEntry`, `createRotationEntryId`, `toRotationEditorEntries`, `stripRotationEditorIds`
- `BLOCKING_JOB_STATUSES_FOR_SLOT_MUTATION`, `isSlotActionBlockedByJobStatus`, `getSlotMutationBlockedReason`
- `formatShortDeckLabel`, `getAccountHealthDotClass`
- `isDerivedScheduledJob`, `DERIVED_SCHEDULED_TOOLTIP`
- `applyBaselineEnabledToggle`, `applyEnabledToggleToScheduleList`

---

## Verification Results

| Check | Command | Exit | Result |
| --- | --- | --- | --- |
| Backend tests | `cd insta-api; .\gradlew.bat fastTest --offline` (unsandboxed due to sandbox lockfile denial on scoop Gradle wrapper dist) | `0` | **BUILD SUCCESSFUL** — 233/233 tests passed across 32 XML suites (`AutoQueueServiceTests`: 5/5, 0 failures, 0 errors, 0 skipped) |
| Frontend tests | `cd carousel-maker-ui; npm test` | `0` | **261/261 passed** across 70 suites (includes 4 new Story 1 helper tests) |
| Frontend typecheck | `cd carousel-maker-ui; npm run typecheck` | `0` | Passed (`tsc --noEmit`) |
| Frontend lint | `cd carousel-maker-ui; npm run lint` | `0` | `oxlint --deny-warnings`: **0 warnings, 0 errors** (107 files) |
| Frontend build | `cd carousel-maker-ui; npm run build` | `0` | `vite build` succeeded in 982ms |
| Confirm/alert scan | PowerShell `Select-String -Pattern "window\.(confirm|alert)\s*\("` across `AutoQueuePanel.tsx`, `components/auto-queue/*.tsx`, `useAutoQueueController.ts` | `0` | **ZERO_CONFIRM_ALERT_CALLS** (only a comment mentions `never window.confirm` on `useAutoQueueController.ts:169`) |

---

## Not Verified (Manual Smoke Checks Remaining)
- **Browser / Playwright runtime verification not executed** (requires running stack + interactive viewport checks):
  - `REQ-02`: Edit `rotation` in live UI, click `Enabled` toggle, confirm dirty badge stays visible and edited `rotation` survives.
  - `REQ-03`: Focus step #2 pillar input, click `↑` reorder button, verify DOM focus and typed value move cleanly with the row.
  - `REQ-04`: Open `aq-grid-drawer` (`1440×900`) and `aq-mobile-sheet` (`390×844`), verify `Tab` wraps cleanly inside dialog, `Escape` closes and restores focus to trigger, and mobile sheet exposes `Skip`, `Regenerate`, `Open in Queue`, `Invent Topic & Generate`, and `Approve`.

## Incidental Findings
- `insta-api` Gradle wrapper fails inside the Windows sandbox with `FileNotFoundException` on `gradle-9.3.1-bin.zip.lck (Access is denied)` and requires running unsandboxed.
- `carousel-maker-ui/src/hooks/useAutoQueueController.ts` initially kept `inventAndGenerateAutoQueueSlot`, `regenerateAutoQueueSlot`, and `skipAutoQueueSlot` imports after splitting `SlotReviewPane`/`BroadcastGrid`; removed immediately to pass `oxlint --deny-warnings`.
- `npm test` was run once before removing those 3 unused imports in `useAutoQueueController.ts` (tests import only `tests/*.test.ts` targets and `autoQueueHelpers.ts` / `autoQueueApi.ts`, which were unchanged afterward). `lint`, `typecheck`, and `build` were all re-run and passed after the cleanup.
