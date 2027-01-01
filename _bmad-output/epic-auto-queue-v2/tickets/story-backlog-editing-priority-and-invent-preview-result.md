# Story 4 Result: Topic Backlog Inline Editing, Priority Reorder, and Gemini Preview-Before-Save

- **Ticket:** [story-backlog-editing-priority-and-invent-preview.md](story-backlog-editing-priority-and-invent-preview.md)
- **Status:** Implemented (scoped unit tests + oxlint green; Wave 3 integration wiring required in `useAutoQueueController.ts`, `AutoQueuePage.tsx`, and `ScheduleEditorTab.tsx`)
- **Branch:** Directly on `main` respecting strict parallel file ownership boundaries (zero commits, zero branches/worktrees, zero backend/Java changes).

---

## Summary of Changes (`REQ-13`..`REQ-16`)

1. **REQ-13 — Full topic PATCH client helper & swap order helper (`src/services/autoQueueApi.ts`, `tests/autoQueueApi.test.ts`):**
   - Verified field parity against `PatchAutoQueueTopicRequest.java` (`topic`, `pillar`, `tone`, `deckFormat`, `slideCount`, `status`, `sortOrder`) and `InventTopicsRequest.java` (`deckFormat`, `pillar`, `tone`, `count`, `slideCount`, `instagramAccountId`, `persist`).
   - Added `PatchAutoQueueTopicPayload`, `TopicOrderSwapPatch`, `patchAutoQueueTopic(topicId, patch, options?)`, and `computeTopicOrderSwapPatches(orderedPendingTopics, index, direction)`.
   - Kept `patchAutoQueueTopicStatus(topicId, status, options?)` as a thin wrapper calling `patchAutoQueueTopic(topicId, { status }, options)`.
   - `computeTopicOrderSwapPatches` swaps `sortOrder` directly when distinct, and monotonically re-normalizes colliding/tied values so persisted ordering always reflects the swap while keeping non-colliding higher values intact.
   - Added 4 new tests in `tests/autoQueueApi.test.ts` (total 6/6 passing) covering all 7 PATCH fields, status wrapper delegation, `inventAutoQueueTopics` with `persist: false`, and normal/tied/partial-tie/boundary `sortOrder` swaps.

2. **REQ-14 — Inline edit & priority reorder (`src/components/auto-queue/TopicBacklogTab.tsx`):**
   - Added per-row inline `Edit` mode covering `topic`, `pillar`, `tone`, `deckFormat`, and `slideCount` (`3–10`, disabled for `REPO_CARD_LEGACY`).
   - Validates non-blank topic title and integer `slideCount` in `3–10` when non-legacy; prevents React controlled `NaN` warnings when input is cleared.
   - Saves via optional `onUpdateTopic?: (topicId, patch) => Promise<void> | void` with inline error handling (never closes row editor on failure; safely disabled when omitted).
   - Added `↑` / `↓` priority buttons on `PENDING` rows (disabled at bounds, while busy, or when neither `onReorderTopic` nor `onUpdateTopic` is supplied). Uses optional `onReorderTopic` if provided, otherwise falls back directly to `onUpdateTopic` for each patch produced by `computeTopicOrderSwapPatches`.

3. **REQ-15 — Gemini `persist: false` preview-before-save modal (`src/components/auto-queue/InventTopicsPreviewModal.tsx`, `src/components/auto-queue/StockStrip.tsx`):**
   - Created `InventTopicsPreviewModal` built on `useDialogFocus` (`role="dialog"`, `aria-modal="true"`, `Tab` trap, `Escape` dismissal, focus restoration).
   - Displays all returned suggestions pre-checked with per-item checkboxes, Select/Unselect all toggle, editable title inputs with blank-title validation for selected rows, and format/pillar/tone/slide summary.
   - Includes `Regenerate` button, **`Save N Selected Topics`** button (singular `Save 1 Selected Topic` when `N === 1`, disabled when `N === 0`, blank selected title, loading, or saving), and `Cancel` / close discarding unconfirmed suggestions with zero `POST /topics` requests.
   - Displays Gemini `429` quota countdown notice inline without dismissing the modal, plus an empty-result state (`0` suggestions) with a `Try again` button.
   - Extended `StockStrip.tsx` with optional `recommendedPillar?: string | null` and `onInventPreviewLabel?: string` without breaking existing `StockStripProps`.

4. **REQ-16 — Insights winning-pillar advisory badge (`src/hooks/useAutoQueueInsights.ts`, `TopicBacklogTab.tsx`, `StockStrip.tsx`):**
   - Created `useAutoQueueInsights(instagramAccountId?, options?)` reusing `fetchAnalyticsSummary` from `src/services/instaApi.ts` with TanStack Query (`retry: false`, `staleTime: 5 * 60_000`).
   - Returns `{ recommendedPillar: string | null, totalSamples: number, isLoading: boolean }`; returns `recommendedPillar: null` silently on errors, empty responses, or `totalSamples <= 0` (never throws, never renders an error banner).
   - In `TopicBacklogTab.tsx`, renders a clickable `"Insights pick: {pillar}"` chip next to the Pillar input when `recommendedPillar` is non-blank (calls `onUseRecommendedPillar(pillar)` or falls back to `onChangeNewTopicPillar(pillar)`).

5. **Styling (`src/styles/auto-queue-v2-backlog.css`):**
   - New dedicated stylesheet consuming `--aq-*` / `--color-*` / `--font-*` tokens from `auto-queue.css` and `src/index.css` (imported by `TopicBacklogTab.tsx`, `InventTopicsPreviewModal.tsx`, and `StockStrip.tsx`). Includes responsive `<= 900px` `44px` touch targets and `prefers-reduced-motion` rules.

---

## Files Changed / Created

### Modified Files
- `carousel-maker-ui/src/services/autoQueueApi.ts`
- `carousel-maker-ui/tests/autoQueueApi.test.ts`
- `carousel-maker-ui/src/components/auto-queue/TopicBacklogTab.tsx`
- `carousel-maker-ui/src/components/auto-queue/StockStrip.tsx`

### Created Files
- `carousel-maker-ui/src/hooks/useAutoQueueInsights.ts`
- `carousel-maker-ui/src/components/auto-queue/InventTopicsPreviewModal.tsx`
- `carousel-maker-ui/src/styles/auto-queue-v2-backlog.css`
- `_bmad-output/epic-auto-queue-v2/tickets/story-backlog-editing-priority-and-invent-preview-result.md`

---

## Exported Signatures & Optional Props (Wave 3 Wiring Contract)

### `src/services/autoQueueApi.ts`
- `export interface PatchAutoQueueTopicPayload` (`topic?`, `pillar?`, `tone?`, `deckFormat?`, `slideCount?`, `status?`, `sortOrder?`)
- `export interface TopicOrderSwapPatch` (`topicId: string`, `sortOrder: number`)
- `export const computeTopicOrderSwapPatches = <T extends { id: string; sortOrder: number }>(orderedPendingTopics: readonly T[], index: number, direction: -1 | 1): TopicOrderSwapPatch[] | null`
- `export const patchAutoQueueTopic = (topicId: string, patch: PatchAutoQueueTopicPayload, options?: AutoQueueRequestOptions): Promise<AutoQueueTopic>`
- `export const patchAutoQueueTopicStatus = (topicId: string, status: AutoQueueTopicStatus, options?: AutoQueueRequestOptions): Promise<AutoQueueTopic>` (wrapper)

### `src/hooks/useAutoQueueInsights.ts`
- `export const AUTO_QUEUE_INSIGHTS_KEY = ['analytics-summary'] as const`
- `export interface UseAutoQueueInsightsOptions { enabled?: boolean }`
- `export interface UseAutoQueueInsightsResult { recommendedPillar: string | null; totalSamples: number; isLoading: boolean }`
- `export function useAutoQueueInsights(instagramAccountId?: string | null, options?: UseAutoQueueInsightsOptions): UseAutoQueueInsightsResult`

### `src/components/auto-queue/TopicBacklogTab.tsx` (new optional props)
- `onUpdateTopic?: (topicId: string, patch: PatchAutoQueueTopicPayload) => Promise<void> | void`
- `onReorderTopic?: (topicId: string, direction: -1 | 1) => Promise<void> | void`
- `recommendedPillar?: string | null`
- `onUseRecommendedPillar?: (pillar: string) => void`

### `src/components/auto-queue/StockStrip.tsx` (new optional props)
- `recommendedPillar?: string | null`
- `onInventPreviewLabel?: string`

### `src/components/auto-queue/InventTopicsPreviewModal.tsx`
- `export interface InventTopicsPreviewModalProps`: `isOpen`, `items: readonly InventedTopicItem[]`, `deckFormat?`, `pillar?`, `tone?`, `isLoading?`, `isSaving?`, `isQuotaBlocked?`, `retryCountdownSeconds?`, `errorMessage?`, `onClose`, `onRegenerate?`, `onSaveSelected: (items: InventedTopicItem[]) => Promise<void> | void`

---

## Wave 3 Integration Wiring Needed
1. Wire `useAutoQueueController.ts` / `AutoQueuePage.tsx` / `AutoQueuePanel.tsx` to:
   - Call `patchAutoQueueTopic` for `onUpdateTopic` (and invalidate `AUTO_QUEUE_TOPICS_KEY` + `AUTO_QUEUE_STOCK_TOPICS_KEY`).
   - Switch **Invent Topics (Gemini)** buttons (backlog + stock strip) to `inventAutoQueueTopics({ ..., persist: false })`, open `InventTopicsPreviewModal`, keep modal open on `429` quota errors, and call `createAutoQueueTopics` on `onSaveSelected`.
   - Call `useAutoQueueInsights(selectedAccountId)` and pass `recommendedPillar` into `TopicBacklogTab`, `StockStrip`, and `ScheduleEditorTab` (REQ-16 Schedule Editor chip was intentionally left untouched due to parallel file ownership).

---

## Verification Results

| Check | Command | Exit | Result |
| --- | --- | --- | --- |
| Scoped API unit tests | `cd carousel-maker-ui; node --test tests/autoQueueApi.test.ts` | `0` | **6/6 passed** (390ms) |
| Scoped oxlint | `cd carousel-maker-ui; npx oxlint --deny-warnings src/services/autoQueueApi.ts src/hooks/useAutoQueueInsights.ts src/components/auto-queue/TopicBacklogTab.tsx src/components/auto-queue/InventTopicsPreviewModal.tsx src/components/auto-queue/StockStrip.tsx tests/autoQueueApi.test.ts` | `0` | **0 warnings, 0 errors** (6 files) |
| Post-fix re-lint | `cd carousel-maker-ui; npx oxlint --deny-warnings src/components/auto-queue/TopicBacklogTab.tsx src/components/auto-queue/StockStrip.tsx` | `0` | **0 warnings, 0 errors** |
| Confirm/alert scan | `Select-String -Pattern "window\.(confirm|alert)\s*\("` across Story 4 source files | `0` | **0 matches** |

## Concerns / Not Verified
- `uv run --no-cache _bmad/scripts/render_skill.py` could not fetch `jinja2` from PyPI inside the sandbox (`403 Forbidden`); proceeded strictly per the ticket, UX contract, `DESIGN.md`, and Story 1 result.
- Full `npm run typecheck` / `npm run build` / `npm test` intentionally skipped per instructions while sibling workers edit other files concurrently (to be run in Wave 3).
- Browser/Playwright manual smoke checks for inline edit, `↑`/`↓` reorder persistence, `InventTopicsPreviewModal` focus trap + `429` behavior, and `500` analytics silent failure remain for Wave 3 integration testing.
