# Story 2 Result: Top-level `/auto-queue` Route, URL State, and Multi-Timezone Controls

- **Ticket:** [story-top-level-route-url-state-and-timezones.md](story-top-level-route-url-state-and-timezones.md)
- **Status:** Implemented and scoped-verified (parallel Wave 2 on `main`; full `tsc`/`vite build` and cross-component Wave 3 wiring pending)
- **Branch/Commit:** Directly on `main`; no commits, branches, or worktrees created. Strict parallel file-ownership boundaries observed.

---

## Summary of Changes (`REQ-06`..`REQ-08`)

1. **REQ-06 — Top-level `/auto-queue` route & URL state:**
   - Added `'/auto-queue': '/#/auto-queue'` and `'/auto-queue/': '/#/auto-queue'` to `HASH_ROUTE_MAP` in `carousel-maker-ui/src/utils/queueHelpers.ts`.
   - Extended `normalizeHashRoutePath(pathname, hash, search = '')` (backward-compatible optional 3rd parameter) to preserve query strings during direct path normalization.
   - Created `carousel-maker-ui/src/pages/AutoQueuePage.tsx` rendering the `/auto-queue` page shell (`Manual Generator →` link back to `/auto`) and `<AutoQueuePanel initialSubTab={urlState.tab} initialLayout={urlState.layout} />` driven by `parseAutoQueueSearchParams(searchParams)`.
   - Updated `carousel-maker-ui/src/AppRouter.tsx` to import `./styles/auto-queue-v2-tz.css`, pass `window.location.search` to `normalizeHashRoutePath`, add top-level `<NavLink to="/auto-queue">Auto-Queue</NavLink>`, and mount `<Route path="/auto-queue" element={<AutoQueuePage />} />`.
   - Updated `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx` to remove the nested `Manual Generator | Daily Auto-Queue` mode switch and `AutoQueuePanel` import, redirect `?tab=auto-queue` via `<Navigate to={buildAutoQueueRedirectTarget(searchParams)} replace />` (preserving extra query params), and display a compact `<Link to="/auto-queue">Manage daily schedule in Auto-Queue →</Link>`.
   - Added responsive `@media (max-width: 768px)` / `420px` wrapping rules for `.route-nav` in `carousel-maker-ui/src/styles/auto-queue-v2-tz.css` (2-column grid with wrapped links and unclipped `Accounts` button, `>= 40px` touch targets).

2. **REQ-07 — Dynamic per-schedule timezone helpers & toolbar extension points:**
   - Created `carousel-maker-ui/src/utils/autoQueueTimezoneHelpers.ts` (Node TS-stripping compatible, `.ts` relative imports) providing dynamic timezone catalog/validation, short-label & UTC-offset formatting, Approve button labeling, Broadcast Grid corner labeling, `HH:mm` slot-time chip operations, and URL search-param/redirect helpers.
   - Extended `carousel-maker-ui/src/components/auto-queue/AutoQueueToolbar.tsx` with optional props (`windowLabel?`, `windowControls?`, `scheduleZoneLabel?`), preserving existing default rendering (`Last 3d → Next 7d`).

3. **REQ-08 — Structured timezone & slot-time controls in `ScheduleEditorTab.tsx`:**
   - Replaced raw text `aq-timezone-input` with a searchable filter input (`id="aq-timezone-search"`) + `<select id="aq-timezone-input">` backed by `getSupportedTimeZones()`, plus a live `"Current time in zone"` & UTC offset preview (`formatCurrentTimeInZone`, `getUtcOffsetLabel`, refreshed every 30s).
   - Replaced comma-separated `aq-slot-times-input` with interactive `HH:mm` time chips (`{time} ×`, `<input id="aq-slot-times-input" type="time">` + `Add` button, deduplicated, sorted, max 6 with inline `role="alert"` validation error for invalid/duplicate/7th entries), syncing through existing `slotTimesText` / `onChangeSlotTimesText` props so backend payload format is unchanged.
   - Added optional `recommendedPillar?: string | null` and `onApplyRecommendedPillar?: (pillar: string) => void` props rendering an `"Insights pick: {pillar}"` chip in the rotation header for Story 4 Wave 3 wiring.
   - Removed the hardcoded `"IST"` copy from the empty state and added dynamic short zone badges on account pills and next-run text.

---

## Changed & Created Files

### Modified Files
- `carousel-maker-ui/src/AppRouter.tsx`
- `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx`
- `carousel-maker-ui/src/utils/queueHelpers.ts`
- `carousel-maker-ui/tests/queueHelpers.test.ts`
- `carousel-maker-ui/src/components/auto-queue/AutoQueueToolbar.tsx`
- `carousel-maker-ui/src/components/auto-queue/ScheduleEditorTab.tsx`

### Created Files
- `carousel-maker-ui/src/pages/AutoQueuePage.tsx`
- `carousel-maker-ui/src/utils/autoQueueTimezoneHelpers.ts`
- `carousel-maker-ui/src/styles/auto-queue-v2-tz.css`
- `carousel-maker-ui/tests/autoQueueTimezoneHelpers.test.ts`

*(Zero files touched outside the strict Story 2 ownership boundary. No edits to `useAutoQueueController.ts`, `AutoQueuePanel.tsx`, `auto-queue.css`, `autoQueueHelpers.ts`, `autoQueueApi.ts`, `ReviewDesk.tsx`, `BroadcastGrid.tsx`, `SlotReviewPane.tsx`, `TopicBacklogTab.tsx`, `StockStrip.tsx`, or Java files.)*

---

## Exported Contract for Wave 3 Integration

### `carousel-maker-ui/src/utils/autoQueueTimezoneHelpers.ts`
```ts
export const MAX_SLOT_TIMES = 6;
export const CURATED_IANA_TIMEZONES: readonly string[];
export const AUTO_QUEUE_URL_SUB_TABS = ['inbox', 'backlog', 'schedule'] as const;

export type AutoQueueUrlSubTab = 'inbox' | 'backlog' | 'schedule';
export type AutoQueueUrlLayout = 'desk' | 'grid';

export interface SlotTimezoneLike { instagramAccountId: string }
export interface ScheduleTimezoneLike { timezone?: string | null }
export interface BroadcastCornerScheduleLike { generateAtTime?: string | null; timezone?: string | null }
export interface AddSlotTimeChipResult { chips: string[]; error?: string }
export interface AutoQueueUrlState {
  tab: AutoQueueUrlSubTab;
  layout: AutoQueueUrlLayout;
  account: string;
  slot: string | null;
  from: string | null;
  to: string | null;
}
export interface AutoQueueUrlPatch {
  tab?: AutoQueueUrlSubTab | null;
  layout?: AutoQueueUrlLayout | null;
  account?: string | null;
  slot?: string | null;
  from?: string | null;
  to?: string | null;
}

export const isSameTimeZone: (a: string | null | undefined, b: string | null | undefined) => boolean;
export const isValidTimeZone: (zone: string | null | undefined) => boolean;
export const getSupportedTimeZones: () => string[];
export const resolveSlotTimezone: (
  slot: SlotTimezoneLike | null | undefined,
  scheduleByAccountId: ReadonlyMap<string, ScheduleTimezoneLike>,
  fallback?: string,
) => string;
export const getTimeZoneShortLabel: (zone: string, instant?: string | number | Date) => string;
export const getUtcOffsetLabel: (zone: string, instant?: string | number | Date) => string;
export const formatCurrentTimeInZone: (zone: string, now?: string | number | Date) => string;
export const formatApproveButtonLabel: (
  instant: string | null | undefined,
  scheduleZone: string,
  browserZone?: string,
) => string;
export const formatBroadcastGridCornerLabel: (
  schedules: readonly BroadcastCornerScheduleLike[],
  instant?: string | number | Date,
) => string;
export const parseSlotTimesChips: (text: string) => string[];
export const serializeSlotTimesChips: (chips: readonly string[]) => string;
export const addSlotTimeChip: (chips: readonly string[], value: string, max?: number) => AddSlotTimeChipResult;
export const removeSlotTimeChip: (chips: readonly string[], value: string) => string[];
export const parseAutoQueueSearchParams: (searchParams: URLSearchParams | string) => AutoQueueUrlState;
export const buildAutoQueueSearchParams: (
  current: URLSearchParams | string,
  patch: AutoQueueUrlPatch,
) => URLSearchParams;
export const buildAutoQueueRedirectTarget: (search: URLSearchParams | string) => string;
```

### `carousel-maker-ui/src/utils/queueHelpers.ts`
- `HASH_ROUTE_MAP` now includes `'/auto-queue': '/#/auto-queue'` and `'/auto-queue/': '/#/auto-queue'`.
- `normalizeHashRoutePath(pathname: string, hash: string, search: string = ''): string | null`.

### Optional Props Added
- `AutoQueueToolbarProps`:
  - `windowLabel?: string`
  - `windowControls?: ReactNode`
  - `scheduleZoneLabel?: string`
- `ScheduleEditorTabProps`:
  - `recommendedPillar?: string | null`
  - `onApplyRecommendedPillar?: (pillar: string) => void`

---

## Wave 3 Wiring Checklist
1. **`AutoQueuePage.tsx` + `AutoQueuePanel.tsx` + `useAutoQueueController.ts`:**
   - Pass `account`, `slot`, `from`, `to` from `parseAutoQueueSearchParams` into `AutoQueuePanel` / `useAutoQueueController` and call `buildAutoQueueSearchParams` on tab/layout/account/slot/window changes so browser Back/Forward and bookmarks stay fully synced.
   - Pass `windowLabel`, `windowControls`, and `scheduleZoneLabel` into `AutoQueueToolbar`.
   - Stop blindly passing `DEFAULT_AUTO_QUEUE_TIMEZONE` when a single active account/schedule specifies a different `timezone`.
2. **`ReviewDesk.tsx`, `BroadcastGrid.tsx`, `SlotReviewPane.tsx`:**
   - Use `resolveSlotTimezone`, `getTimeZoneShortLabel`, `isSameTimeZone`, and `formatApproveButtonLabel` for slot timestamps, day headers, KPI labels, review headers, and `Approve for {time} {zone}` buttons (showing `your time: …` when browser timezone differs).
   - Replace hardcoded `"Night-before @ 20:00"` in `BroadcastGrid.tsx` corner with `formatBroadcastGridCornerLabel(schedules)`.
3. **`ScheduleEditorTab.tsx` (Story 4):**
   - Pass `recommendedPillar` and `onApplyRecommendedPillar` from Insights integration.

---

## Verification Results

| Check | Command | Exit | Result |
| --- | --- | --- | --- |
| Scoped unit tests | `Set-Location carousel-maker-ui; node --test tests/queueHelpers.test.ts tests/autoQueueTimezoneHelpers.test.ts` | `0` | **28/28 passed** across 10 suites (303.9ms) |
| Scoped lint | `Set-Location carousel-maker-ui; npx oxlint --deny-warnings src/AppRouter.tsx src/pages/AutoGeneratorPage.tsx src/pages/AutoQueuePage.tsx src/utils/queueHelpers.ts src/utils/autoQueueTimezoneHelpers.ts src/components/auto-queue/ScheduleEditorTab.tsx src/components/auto-queue/AutoQueueToolbar.tsx tests/queueHelpers.test.ts tests/autoQueueTimezoneHelpers.test.ts` | `0` | **0 warnings, 0 errors** (9 files, 32ms) |

---

## Not Verified (Deferred to Wave 3 / Manual Smoke)
- Full `npm run typecheck`, `npm test`, and `npm run build` intentionally skipped in Wave 2 while sibling workers edit other files concurrently on `main`.
- Runtime browser/Playwright checks not yet executed:
  - Navigate to `#/auto?tab=auto-queue&layout=grid` and confirm immediate `replace: true` redirect to `#/auto-queue?layout=grid`.
  - Inspect top `.route-nav` at `390×844` and `768×1024` to confirm clean link wrapping and zero `Accounts` button clipping.
  - Select `America/New_York` in `ScheduleEditorTab`, add/remove time chips up to 6, attempt a 7th chip, verify inline validation error and identical save payload.
