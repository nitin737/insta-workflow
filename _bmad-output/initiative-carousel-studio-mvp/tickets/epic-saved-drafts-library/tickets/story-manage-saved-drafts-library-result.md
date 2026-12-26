---
title: "Manage saved drafts with search, sort, rename, duplicate, and delete"
ticket: "2"
status: built
interactive: true
review: "medium"
baseline_revision: "86d33c499179bbd03ba0e4a2b3120391dac9a17f"
---

# Manage saved drafts with search, sort, rename, duplicate, and delete — Result

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E01-REQ-04 | `carousel-maker-ui/src/utils/draftStore.ts` (`buildDuplicatedDraftRecord`, `duplicate`), `carousel-maker-ui/src/hooks/useDraftLibrary.ts` (`duplicateDraft`), `carousel-maker-ui/src/components/DraftLibraryBar.tsx` | `node --test` (in-memory + mock IDB single `readwrite` tx); live Chrome CDP | Created `Cobra (Copy)` with distinct `id`, cloned `data`/`slides`/`brandKitId`, fresh timestamps, source unchanged, and moved to top of list. |
| E01-REQ-05 | `carousel-maker-ui/src/utils/draftStore.ts` (`applyDraftUpdate`), `carousel-maker-ui/src/hooks/useDraftLibrary.ts` (`renameDraft`), `carousel-maker-ui/src/components/DraftLibraryBar.tsx` | `node --test`; live Chrome CDP (`AFTER_RENAME`) | Trimmed rename (`Cobra` → `Cobra CLI`) persisted in `IndexedDB` and re-sorted to index `0`; `normalizeDraftName` runs before `nowFactory()`. |
| E01-REQ-05 (blank guard) | `carousel-maker-ui/src/components/DraftLibraryBar.tsx`, `carousel-maker-ui/src/utils/draftStore.ts` | `node --test`; live Chrome CDP (`BLANK_RENAME_ERROR`) | Submitting `"   "` showed inline error `"Draft name cannot be blank."` and left stored name unchanged. |
| E01-REQ-06 | `carousel-maker-ui/src/utils/draftStore.ts` (`delete`), `carousel-maker-ui/src/hooks/useDraftLibrary.ts` (`deleteDraft`), `carousel-maker-ui/src/components/DraftLibraryBar.tsx` | `node --test` (in-memory + mock IDB single `readwrite` tx) | Inline confirm bar (`Confirm Delete` / `Cancel`) removed only target record; missing ID returns `NOT_FOUND`. |
| E01-REQ-06 (active draft) | `carousel-maker-ui/src/hooks/useDraftLibrary.ts`, `carousel-maker-ui/src/components/DraftLibraryBar.tsx` | Live Chrome CDP (`AFTER_ACTIVE_DELETE`) | Deleting active `Rust Tokio` cleared `activeName: null` while preserving `canvasHandle: "@stay_on_canvas"` on screen. |
| E01-REQ-07 | `carousel-maker-ui/src/utils/draftStore.ts` (`filterDrafts`), `carousel-maker-ui/src/components/DraftLibraryBar.tsx` | `node --test`; live Chrome CDP (`INITIAL_NAMES`, `SEARCH_RUST`, `SEARCH_EMPTY`) | Sorted newest-first; case-insensitive filter across `name`, `topic`, `pillar`, `tone`; distinct empty states for zero drafts vs zero search matches (with `Clear search`). |
| E01-REQ-12 (OKR-1) | `carousel-maker-ui/src/utils/draftStore.ts`, `carousel-maker-ui/src/hooks/useDraftLibrary.ts` | `node --test` (simulated reload); live Chrome CDP hard reload + `/` → `/auto` | Exact list `['Cobra CLI', 'Cobra (Copy)']` persisted across reload and route switch to `/#/auto`. |
| INV-1 / INV-2 / INV-5 | `carousel-maker-ui/src/components/DraftLibraryBar.tsx`, `carousel-maker-ui/src/styles/drafts.css` | Live Chrome CDP (`leakInSlide: false`) + full suite | Story 1.1 schema/`importCarouselDraft`/`localStorage` keys intact; modal portaled outside `#slide-N`; zero backend calls. |

## Verification Commands

- `node --test` (in `carousel-maker-ui`): exited `0` (`92 pass, 0 fail, 26 suites`)
- `tsc --noEmit` (in `carousel-maker-ui`): exited `0`
- `npm run lint` (`oxlint`, in `carousel-maker-ui`): exited `0` (`0 warnings and 0 errors`, 39 files)
- `npm run build` (`vite build`, in `carousel-maker-ui`): exited `0` (`1.16s`)
- Live headless Chrome CDP (`verify_drafts_1_2_cdp.mjs` against `vite preview`): exited `0`, `LIVE_CDP_1_2=PASS`, `0` console errors, `0` page errors

## Review

- **Level:** `medium` (fresh read-only `research` subagent; session model fallback — no custom `review_model` configured).
- **Verdict:** 0 critical/high defects; 3 confirmed low-severity findings fixed in one pass and re-verified:
  1. `[LOW]` Reset `searchQuery` when opening Draft Library and handled `Escape` inside the `window` `keydown` listener when the search input is focused and non-empty (clears query instead of closing modal).
  2. `[LOW]` Hid native `::-webkit-search-cancel-button` / `::-webkit-search-decoration` in `drafts.css` to prevent overlapping `.draft-search-clear`.
  3. `[LOW]` Gated sidebar card `statusNotice`/`storeError` live regions with `!isOpenModalOpen` (preventing duplicate `role="status"`/`role="alert"` announcements) and added a `Dismiss` button inside the modal error box.
- **Rejected findings:** None.
- **Note:** `applyDraftUpdate` was also refined before review to run `normalizeDraftName` before calling `nowFactory()`.
- **Coverage notes:** Automated tests cover `draftStore.ts` helpers, in-memory repo, and mock `IDBFactory` single-transaction `duplicate()`/`delete()`; UI/hook interaction flows were verified via live headless Chrome CDP (`verify_drafts_1_2_cdp.mjs`).
