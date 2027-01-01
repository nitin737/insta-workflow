# Epic Auto-Queue v2 — Follow-Up Fixes Result

Status: **complete** (no commits or branch/worktree changes; `insta-api/` untouched).

## Changes Implemented

1. **Clearable string `slideCount` drafts**
   - [TopicBacklogTab.tsx](file:///C:/Users/nitin/Desktop/dev/insta-workflow/carousel-maker-ui/src/components/auto-queue/TopicBacklogTab.tsx): replaced numeric `onChange` fallback (`|| 6`) on the add-topic `slideCount` input with a clearable string draft (`newTopicSlideCountDraft`) synced via `useEffect`, clamping `3–10` on blur and validating `3–10` on submit (with inline `role="alert"` error and `noValidate` on the form). Cleared error when switching to `REPO_CARD_LEGACY` (where the input remains hidden).
   - [ScheduleEditorTab.tsx](file:///C:/Users/nitin/Desktop/dev/insta-workflow/carousel-maker-ui/src/components/auto-queue/ScheduleEditorTab.tsx): added per-entry string drafts (`slideCountDrafts` keyed by `entry.id`) for rotation step `slideCount` inputs (kept disabled with value `'5'` for `REPO_CARD_LEGACY`), clamping `3–10` on blur, validating `3–10` on submit with inline `role="alert"` feedback, and clearing drafts on account switch or format change.
   - `useAutoQueueController.ts` props remain unchanged and backwards compatible.

2. **Mixed-timezone `buildBroadcastMatrixRows` + non-IST `computeUtcClockForLocalSlot`**
   - [autoQueueHelpers.ts](file:///C:/Users/nitin/Desktop/dev/insta-workflow/carousel-maker-ui/src/utils/autoQueueHelpers.ts): added `isValidIanaTimeZone`, `getTimeZoneOffsetMs`, and `localSlotToUtcDate` (two-pass `Intl.DateTimeFormat` offset resolution for accurate DST conversion, rejecting invalid calendar dates/timezones without throwing). Updated `computeUtcClockForLocalSlot` to work for any valid IANA timezone. Updated `buildBroadcastMatrixRows` to convert configured `slotTimes` from schedules in other timezones into true `targetTz` instants filtered to `[todayKey, tomorrowKey]` (using exact `utcClockOverride` for placeholder rows) and guarded invalid target/schedule timezones. Signatures remain backwards compatible.
   - [autoQueueHelpers.test.ts](file:///C:/Users/nitin/Desktop/dev/insta-workflow/carousel-maker-ui/tests/autoQueueHelpers.test.ts): added unit tests covering `computeUtcClockForLocalSlot` for `Asia/Kolkata`, `Asia/Calcutta`, `America/New_York` (EST/EDT and DST transition days), `UTC`, and invalid inputs, plus mixed-timezone `buildBroadcastMatrixRows` (IST view, NY view cross-day rollover, summer EDT, and invalid timezone fallback).

3. **Skeleton shimmer loading states**
   - [auto-queue.css](file:///C:/Users/nitin/Desktop/dev/insta-workflow/carousel-maker-ui/src/styles/auto-queue.css): updated existing `.aq-skeleton` / `@keyframes aq-shimmer` to use semantic tokens (`--aq-card`/`--color-shell-card-solid`, `--aq-secondary`/`--color-secondary`), added minimal `.aq-sr-only` and layout-matching skeleton card/row/line/badge/thumb classes, and updated `@media (prefers-reduced-motion: reduce)` to disable animation and show a calm static tint (`var(--aq-surface-card, var(--color-surface-card))`).
   - [AutoQueuePanel.tsx](file:///C:/Users/nitin/Desktop/dev/insta-workflow/carousel-maker-ui/src/components/AutoQueuePanel.tsx): replaced spinner+text loading state with layout-matching Review Desk and Broadcast Grid skeleton shimmers (`role="status"`, `aria-busy="true"`, `.aq-sr-only` label, `data-testid="aq-slots-skeleton"`).
   - [TopicBacklogTab.tsx](file:///C:/Users/nitin/Desktop/dev/insta-workflow/carousel-maker-ui/src/components/auto-queue/TopicBacklogTab.tsx): replaced spinner+text loading state with 5 skeleton rows (`role="status"`, `aria-busy="true"`, `.aq-sr-only` label, `data-testid="aq-topics-skeleton"`).

4. **`AutoQueueToolbar` tab ARIA & keyboard navigation**
   - [AutoQueueToolbar.tsx](file:///C:/Users/nitin/Desktop/dev/insta-workflow/carousel-maker-ui/src/components/auto-queue/AutoQueueToolbar.tsx): exported `AUTO_QUEUE_TAB_IDS` and `AUTO_QUEUE_PANEL_IDS`, wired `id` (`aq-tab-*`), `aria-controls` (`aq-panel-*`), roving `tabIndex={active ? 0 : -1}`, and wrapping `ArrowLeft` / `ArrowRight` / `Home` / `End` keyboard navigation that moves focus and selects the target tab. All existing `data-testid` attributes preserved.
   - [AutoQueuePanel.tsx](file:///C:/Users/nitin/Desktop/dev/insta-workflow/carousel-maker-ui/src/components/AutoQueuePanel.tsx): linked all three tabpanels with `id={AUTO_QUEUE_PANEL_IDS.*}` and `aria-labelledby={AUTO_QUEUE_TAB_IDS.*}`.
   - [useAutoQueueController.ts](file:///C:/Users/nitin/Desktop/dev/insta-workflow/carousel-maker-ui/src/hooks/useAutoQueueController.ts): ignored window keydown events originating inside `[role="tablist"]` so `ArrowLeft`/`ArrowRight` tab navigation does not also scrub carousel slides.

## Verification (`carousel-maker-ui`, PowerShell 5.1)

- `npm test` — PASS (296/296 tests, 78 suites, exit 0)
- `npm run typecheck` — PASS (`tsc --noEmit`, exit 0)
- `npm run lint` — PASS (`oxlint --deny-warnings`, 0 warnings, 0 errors, exit 0)
- `npm run build` — PASS (`vite build`, built in 1.17s, exit 0)
- `window.confirm(` / `window.alert(` check across all touched files — 0 matches

## Review Fixes Applied

1. **[MEDIUM] Tab focus drift on dirty-schedule guard** — [useAutoQueueController.ts](file:///C:/Users/nitin/Desktop/dev/insta-workflow/carousel-maker-ui/src/hooks/useAutoQueueController.ts) (`requestSubTab` now returns `false` when intercepted by `pendingNav`, `true` otherwise) and [AutoQueueToolbar.tsx](file:///C:/Users/nitin/Desktop/dev/insta-workflow/carousel-maker-ui/src/components/auto-queue/AutoQueueToolbar.tsx) (`onSelectTab` typed `(tab: AutoQueueSubTab) => boolean | void`; `handleTabKeyDown` focuses `nextTab` only when `onSelectTab(nextTab) !== false`).
2. **[MEDIUM] DST spring-forward gap in `localSlotToUtcDate`** — [autoQueueHelpers.ts](file:///C:/Users/nitin/Desktop/dev/insta-workflow/carousel-maker-ui/src/utils/autoQueueHelpers.ts) checks `offset3 === offset2` at `candidate = naiveUtcMs - offset2`, and shifts gap times forward with `new Date(Math.max(guess1, candidate))` matching `java.time.LocalDateTime.atZone`. Added unit tests in [autoQueueHelpers.test.ts](file:///C:/Users/nitin/Desktop/dev/insta-workflow/carousel-maker-ui/tests/autoQueueHelpers.test.ts) asserting `computeUtcClockForLocalSlot('2027-03-14', '02:30', 'America/New_York') === '07:30Z'` and `computeUtcClockForLocalSlot('2027-03-28', '02:30', 'Europe/Berlin') === '01:30Z'`.
3. **[LOW] Draft/error cleanup** — [ScheduleEditorTab.tsx](file:///C:/Users/nitin/Desktop/dev/insta-workflow/carousel-maker-ui/src/components/auto-queue/ScheduleEditorTab.tsx) clears `slideCountDrafts[entry.id]` on `onRemoveRotation` and clears `slideCountError` on both `onMoveRotation` and `onRemoveRotation`. [TopicBacklogTab.tsx](file:///C:/Users/nitin/Desktop/dev/insta-workflow/carousel-maker-ui/src/components/auto-queue/TopicBacklogTab.tsx) resets `newTopicSlideCountDraft` alongside `newTopicSlideError` when switching to `REPO_CARD_LEGACY`.

## Concerns

- None blocking. Existing inline-edit `slideCount` in `TopicBacklogTab.tsx` was left untouched since it already allows clearing to `''` and validates `3–10` on submit.
