---
title: "Reorderable variable-length slide strip, add/duplicate/delete, and chrome-free exports"
ticket: "2"
status: built
interactive: true
review: "medium"
baseline_revision: "aa8c660aa2b9f33dbc6cc6d8bf8eb8a2a5b498c7"
---

# Reorderable variable-length slide strip, add/duplicate/delete, and chrome-free exports — Result

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E03-REQ-06 | `carousel-maker-ui/src/utils/slideBlockAdapter.ts` (`deepCloneSlideBlock`, `appendSlideBlock`, `duplicateSlideBlockAt`, `deleteSlideBlockAt`), `carousel-maker-ui/src/components/SlideStripBar.tsx`, `App.tsx` | `node --test` (add `DIAGRAM`, deep-clone duplicate with unique generated `id` without `idFactory`, delete down to 1 throws); live Chrome CDP (`AFTER_ADD_DIAGRAM`, `AFTER_DUPLICATE`, `LAST_SLIDE_DELETE_DISABLED`) | **Add Slide** modal appends any of the 6 `SlideBlock` types and selects it; duplicate inserts a deep copy with unique `id` after the source and selects it; delete is disabled at 1 slide and rejected by helper. |
| E03-REQ-07 | `carousel-maker-ui/src/utils/slideBlockAdapter.ts` (`moveSlideBlock`), `SlideStripBar.tsx` (HTML5 DnD with custom MIME `application/x-slide-strip-index` + `‹ / ›` buttons), `App.tsx` | `node --test` (bidirectional reorder + moved index tracking); live Chrome CDP (`AFTER_MOVE_BUTTON`) | Moving Slide 4 left to slot 3 updates deck order and preserves active selection on the moved slide; Swiper mode keeps strip highlight synced; `onDragLeave` guards child flicker. |
| E03-REQ-08 (OKR-4) | `carousel-maker-ui/src/components/PublishToInstagramAction.tsx` (`MAX_UPLOAD_SLIDES = 10` guard), `SlideStripBar.tsx` (strictly outside `#slide-N`), `exportCarousel.ts` | `node --test` (6-slide ZIP `1080×1080` & PDF `1080×1350`, upload cap `<= 10`); live Chrome CDP (`UPLOAD_CAP_GUARD`, `leakCheck: false`) | ZIP & PDF capture exactly 6 slides with zero drag/strip/overflow chrome inside `#slide-N`; 11-slide direct upload is blocked with inline warning and disabled submit while keeping all 11 slides intact. |
| E03-REQ-09 | `carousel-maker-ui/src/components/SlideStripBar.tsx`, `App.tsx` (`isEmptyDeck` starter state, `jsonError` lock) | Live Chrome CDP (`AFTER_BAD_JSON_GUARD`) | Renders empty-deck starter card (`0 slides`) instead of 5 blank legacy slides, loading shimmers, and malformed-JSON recovery banner locking strip mutations so invalid JSON edits are never silently discarded. |
| INV-1 / INV-2 / INV-5 | `SlideStripBar.tsx`, `PublishToInstagramAction.tsx`, `App.tsx` | `node --test`; live Chrome CDP (`CONSOLE_ERRORS []`, `PAGE_ERRORS []`) | `MAX_UPLOAD_SLIDES = 10` unchanged; existing presets and legacy 5-slide rendering preserved; zero editor chrome inside `#slide-N`. |

## Verification Commands

- `node --test` (in `carousel-maker-ui`): exited `0` (`115 pass, 0 fail, 31 suites`)
- `tsc --noEmit` (in `carousel-maker-ui`): exited `0`
- `npm run lint` (`oxlint`, in `carousel-maker-ui`): exited `0` (`0 warnings and 0 errors`, 50 files)
- `npm run build` (`vite build`, in `carousel-maker-ui`): exited `0` (`885ms`)
- Live headless Chrome CDP (`verify_slide_strip_3_2_cdp.mjs` against `vite preview`): exited `0`, `LIVE_CDP_3_2=PASS`, `0` console errors, `0` page errors

## Review

- **Level:** `medium` (fresh read-only `research` subagent; session model fallback — no custom `review_model` configured).
- **Verdict:** `PASS WITH FINDINGS` (`1` `[HIGH]`, `4` `[MEDIUM]`, `3` `[LOW]`). All confirmed findings fixed in one pass and re-verified:
  1. `[HIGH]` Always assign a unique `id` in `duplicateSlideBlockAt` (even without `options.idFactory`), added optional `id?: string` on `SlideBlock` variants + `isOptionalNullableString(raw.id)`, and added a test calling `duplicateSlideBlockAt` without `idFactory`.
  2. `[MEDIUM]` Guarded `applyDeckMutation` with `if (jsonError) return;` and disabled strip mutation controls while `jsonError` is active so malformed JSON edits are never discarded.
  3. `[MEDIUM]` Synced `SlideStripBar`'s `activeSlideIndex` with `effectiveActiveSlide` in Instagram Swiper mode.
  4. `[MEDIUM]` Handled `isEmptyDeck` (`stripSlides.length === 0`) cleanly with `effectiveTotalSlides = 0`, disabled publish/export buttons, and an empty-deck starter card instead of 5 blank legacy slides.
  5. `[MEDIUM]` Switched strip items, `SlideBlockRenderer` slots, and variable `TabbedSlideEditor` tabs to stable `block.id ?? \`${block.type}-${idx}\`` keys.
  6. `[LOW]` Fixed `onDragLeave` child flicker via `e.currentTarget.contains(e.relatedTarget)`, enforced custom MIME type `application/x-slide-strip-index` + strict `/^\d+$/` bounds check on `onDrop`, and added a `Tab`/`Shift+Tab` focus trap in the **Add Slide** modal.
- **Deferred / follow-up:**
  - Mounting `SlideStripBar` on `/#/auto` (`AutoGeneratorPage.tsx`) so generated 11-slide decks can also trim slides directly on `/auto` (and replacing `/auto`'s pre-existing `"Slides Preview (5 Slide System)"` label) noted for `E04` follow-up.
