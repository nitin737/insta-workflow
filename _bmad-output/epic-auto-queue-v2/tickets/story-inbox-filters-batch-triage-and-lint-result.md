# Story 3 Result: Inbox Filters, Date Windowing, Batch Triage, and Pre-Publish Lint

- **Ticket:** [story-inbox-filters-batch-triage-and-lint.md](story-inbox-filters-batch-triage-and-lint.md)
- **Status:** Implemented and scoped-verified (unit tests + `oxlint --deny-warnings` green; full build/typecheck deferred to Wave 3 while sibling Story 2 & Story 4 workers finish concurrently)
- **Branch:** Directly on `main` following strict parallel file boundaries; no commits, branches, or worktrees created.

---

## Summary of Changes (`REQ-09`..`REQ-12`)

1. **REQ-09 — Date-window helpers & Broadcast Grid past-empty collapse:**
   - Implemented pure, DST-safe calendar YMD date-window helpers in `src/utils/autoQueueInboxHelpers.ts` (`10d` = `-3/+7`, `14d` = `0/+14`, forward/back shifting by span length, UTC-safe formatted labels, timezone-aware today YMD lookup, and past-empty row detection).
   - Updated `BroadcastGrid.tsx` to collapse past-date empty rows by default behind a `"Show past empty slots (N)"` / `"Hide past empty slots (N)"` toggle (`data-testid="aq-toggle-past-empty"`), plus optional `todayYmd`, `cornerTitle`, and `cornerLabel` props so Wave 3 can pass Story 2's dynamic schedule timezone and corner label cleanly.

2. **REQ-10 — Status, format, search filters & `InboxFiltersBar.tsx`:**
   - Implemented `matchesInboxStatus`, `computeInboxStatusCounts` (mutually exclusive counts for `Awaiting`, `Overdue`, `Error`, `Approved`, `Published`, `Skipped`, plus total `All`), `filterInboxSlots` (status + format + case-insensitive trimmed search matching `topic`, `accountHandle` / `accountById` handle, or `pillar`), and `hasActiveInboxFilters`.
   - Created `src/components/auto-queue/InboxFiltersBar.tsx` with optional date-window controls slot, status chips with live counts, deck format dropdown, search input, `"Clear filters"` action, and inline batch triage bar.
   - Updated `ReviewDesk.tsx` (and `BroadcastGrid.tsx`) with optional `filtersBar`, `isFiltered`, and `onClearFilters` props; filtered-empty state renders a distinct `"No slots match your filters"` card with `"Clear filters"` action.

3. **REQ-11 — Pre-publish lint advisory chips in `SlotReviewPane.tsx`:**
   - Implemented `getSlotPublishLintWarnings(slot)` in `src/utils/autoQueueInboxHelpers.ts`: safely parses `slot.job?.carouselJson` (returning `[]` on missing/null/empty/malformed JSON without throwing), resolves both variable `slides[]` and legacy `slide1..slide5` via `resolveDeckSlides`, and calls `lintCarouselBeforePublish` with `overflowBySlide: {}`.
   - Rendered non-blocking `.aq-lint-strip` warning badges inside `SlotReviewPane.tsx` (never disabling `Approve`).
   - Updated the existing `Open in Queue` handoff copy to clearly note Studio reopen and Repurpose live at `/queue?jobId=...`.
   - Added optional `approveButtonLabel`, `localTimeNote`, and `scheduleTimeZoneLabel` props on `SlotReviewPaneProps` for Wave 3 dynamic timezone wiring.

4. **REQ-12 — Batch triage & Broadcast Grid keyboard navigation:**
   - Implemented `selectBatchApprovableSlots` (strictly ONLY non-overdue `COMPLETED` slots with a `jobId`), `selectBatchRetryableSlots` (`ERROR`, `FAILED`, `PUBLISH_FAILED`, strictly excluding blocked active jobs `APPROVED`/`PUBLISHING`/`PUBLISHED`), `runBatchSlotOperation` (sequential execution with `onProgress` reporting and partial-failure preservation), and `computeNextGridFocusIndex`.
   - Wired **`Approve Ready (N)`** (`N >= 2`) and **`Retry Failed (N)`** (`N >= 1`) in `InboxFiltersBar.tsx` with inline confirmation strips (explicitly noting overdue, error, and already-approved slots are excluded from batch approve), live `X / N` progress, and dismissible partial-failure summary banner.
   - Added `J`/`K`/`ArrowDown`/`ArrowUp` focus movement, `Enter` drawer open, and `A` approve for focused `COMPLETED` slots inside `BroadcastGrid.tsx` (ignoring keystrokes in `input`/`textarea`/`select`/`[contenteditable]`/`[role="dialog"]` or when the drawer is open), with `.aq-bcast-slot--focused` outline highlight and keyboard hint bar.

---

## Files Created & Modified

### Created
- `carousel-maker-ui/src/utils/autoQueueInboxHelpers.ts`
- `carousel-maker-ui/tests/autoQueueInboxHelpers.test.ts`
- `carousel-maker-ui/src/components/auto-queue/InboxFiltersBar.tsx`
- `carousel-maker-ui/src/styles/auto-queue-v2-inbox.css`
- `_bmad-output/epic-auto-queue-v2/tickets/story-inbox-filters-batch-triage-and-lint-result.md`

### Modified
- `carousel-maker-ui/src/components/auto-queue/ReviewDesk.tsx`
- `carousel-maker-ui/src/components/auto-queue/BroadcastGrid.tsx`
- `carousel-maker-ui/src/components/auto-queue/SlotReviewPane.tsx`

*(Untouched boundary preserved: `auto-queue.css`, `autoQueueHelpers.ts`, `autoQueueApi.ts`, `useAutoQueueController.ts`, `AutoQueuePanel.tsx`, all Story 2/4 files, and all Java files. Zero `window.confirm` / `window.alert` calls.)*

---

## Exported Contract (for Wave 3 Integration)

### `src/utils/autoQueueInboxHelpers.ts`
- Types:
  - `AutoQueueWindowSpan = '10d' | '14d'`
  - `AutoQueueDateWindow = { from: string; to: string; span: AutoQueueWindowSpan }`
  - `InboxStatusFilter = 'ALL' | 'AWAITING' | 'OVERDUE' | 'ERROR' | 'APPROVED' | 'PUBLISHED' | 'SKIPPED'`
  - `InboxFiltersState = { status: InboxStatusFilter; deckFormat: 'ALL' | string; query: string }`
  - `InboxSlotLike`
  - `BatchSlotFailure = { slotId: string; label: string; error: string }`
  - `BatchSlotOperationResult = { succeededIds: string[]; failed: BatchSlotFailure[] }`
  - `BatchSlotProgress = { completed: number; total: number; slotId: string }`
  - `RunBatchSlotOperationOptions<TSlot>`
- Constants:
  - `INBOX_STATUS_FILTER_OPTIONS`
  - `DEFAULT_INBOX_FILTERS`
- Functions:
  - `getTodayYmdInZone(zone?: string, now?: number | Date): string`
  - `createDefaultDateWindow(todayYmd?: string, span?: AutoQueueWindowSpan): AutoQueueDateWindow`
  - `shiftDateWindow(window: AutoQueueDateWindow, direction: -1 | 1): AutoQueueDateWindow`
  - `formatDateWindowLabel(window: AutoQueueDateWindow): string`
  - `isPastEmptyMatrixRow(row: { dateKey: string; slotsByAccount: Readonly<Record<string, unknown>> }, todayYmd: string): boolean`
  - `matchesInboxStatus(slot: InboxSlotLike, status: InboxStatusFilter, nowMs?: number): boolean`
  - `computeInboxStatusCounts(slots: readonly InboxSlotLike[], nowMs?: number): Record<InboxStatusFilter, number>`
  - `hasActiveInboxFilters(filters: InboxFiltersState): boolean`
  - `filterInboxSlots<TSlot extends InboxSlotLike>(slots: readonly TSlot[], filters: InboxFiltersState, accountById?: ReadonlyMap<string, { handle?: string | null }>, nowMs?: number): TSlot[]`
  - `getSlotPublishLintWarnings(slot: InboxSlotLike | null | undefined): LintWarning[]`
  - `selectBatchApprovableSlots<TSlot extends InboxSlotLike>(slots: readonly TSlot[], nowMs?: number): TSlot[]`
  - `selectBatchRetryableSlots<TSlot extends InboxSlotLike>(slots: readonly TSlot[]): TSlot[]`
  - `runBatchSlotOperation<TSlot extends InboxSlotLike>(slots: readonly TSlot[], worker: (slot: TSlot) => Promise<unknown>, options?: RunBatchSlotOperationOptions<TSlot>): Promise<BatchSlotOperationResult>`
  - `computeNextGridFocusIndex(currentIndex: number, total: number, key: string): number`

### `src/components/auto-queue/InboxFiltersBar.tsx`
- `InboxWindowControlsProps`: `{ window, onShift, onToday, onChangeSpan, disabled? }`
- `InboxFiltersBarProps`: `{ filters, statusCounts, availableDeckFormats?, onChangeFilters, onClearFilters, windowControls?, filteredSlots?, nowMs?, onBatchComplete?, approveWorker?, retryWorker?, disabled? }`

### New Optional Props on Existing Components
- `ReviewDeskProps`: `isFiltered?: boolean`, `onClearFilters?: () => void`, `filtersBar?: ReactNode`
- `BroadcastGridProps`: `todayYmd?: string`, `cornerLabel?: string`, `cornerTitle?: string`, `filtersBar?: ReactNode`, `isFiltered?: boolean`, `onClearFilters?: () => void`
- `SlotReviewPaneProps`: `approveButtonLabel?: string`, `localTimeNote?: string | null`, `scheduleTimeZoneLabel?: string`

---

## Verification Results

| Check | Command | Exit | Result |
| --- | --- | --- | --- |
| Story 3 unit tests | `cd carousel-maker-ui; node --test tests/autoQueueInboxHelpers.test.ts` | `0` | **14/14 passed** across 4 suites (date windows, filters/counts, lint helper incl. 31-hashtag / 12-line-code / legacy `CODE_DIFF` / malformed JSON, batch triage exclusions, sequential partial failure, grid keyboard focus) |
| Scoped lint | `cd carousel-maker-ui; npx oxlint --deny-warnings src/utils/autoQueueInboxHelpers.ts src/components/auto-queue/InboxFiltersBar.tsx src/components/auto-queue/ReviewDesk.tsx src/components/auto-queue/BroadcastGrid.tsx src/components/auto-queue/SlotReviewPane.tsx tests/autoQueueInboxHelpers.test.ts` | `0` | **0 warnings, 0 errors** (6 files, 91 rules) |
| Dialog scan | `Select-String "window\.(confirm|alert)\s*\("` across all 5 Story 3 source files | `0` | Zero matches |

---

## Wave 3 Integration Notes & Deferred Checks
- Wire `AutoQueueDateWindow` state (persisted in URL `?from=&to=` via Story 2's `AutoQueuePage.tsx` and passed into `fetchAutoQueueSlots({ from, to, tz })`), `InboxFiltersState`, and `InboxFiltersBar` into `useAutoQueueController.ts` / `AutoQueuePage.tsx` / `AutoQueuePanel.tsx`.
- Pass `onBatchComplete` to call `invalidateAll()` (or refetch slots) after batch approve/retry finishes.
- Pass Story 2's dynamic schedule timezone props (`cornerLabel`, `cornerTitle`, `todayYmd` on `BroadcastGrid`; `approveButtonLabel`, `localTimeNote`, `scheduleTimeZoneLabel` on `SlotReviewPane`).
- Full `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, and Playwright/browser smoke checks (including `J` → `A` in Broadcast Grid, past-empty toggle, lint badge display, and `from`/`to`/`tz` network check) remain for Wave 3.
