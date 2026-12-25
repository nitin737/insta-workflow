---
title: "Edit slides via tabbed visual form editor with raw JSON toggle"
ticket: "3"
status: done
interactive: true
review: "medium"
baseline_revision: "b5c654103822c389c05b047857b1737ee4fccbb2"
---

# Edit slides via tabbed visual form editor with raw JSON toggle — Result

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| REQ-08 | `carousel-maker-ui/src/components/TabbedSlideEditor.tsx`, `carousel-maker-ui/src/utils/slideFormHelpers.ts`, `carousel-maker-ui/src/components/EditorPanel.tsx`, `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx` | `node --test` (`tests/slideFormHelpers.test.ts`); live headless Chrome CDP (`verify_story3.mjs`) on `vite preview` | All 5 slide tabs (`S1`–`S5`) expose structured inputs for every `CarouselData` field (18/18 on Slide 1 including `tags` and `contributorAvatars`, 5/5 on Slide 2 including `features`, 5/5 on Slide 3, 3/3 on Slide 4 including `points`, 6/6 on Slide 5 including `resources` and `ctas`). Live browser edits on Slides 1–5 updated `#slide-1`..`#slide-5` previews immediately and serialized matching JSON on both Classic Studio and Auto-Generate. |
| REQ-09 | `carousel-maker-ui/src/utils/slideFormHelpers.ts` (`updateSlideField`, list helpers), `carousel-maker-ui/src/App.tsx`, `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx` | `node --test` (unknown field preservation & round-trip tests); live headless Chrome CDP (`verify_story3.mjs`) | Unknown root (`customExtraKey`) and slide-level (`slide1.extraSlideKey`) fields survived `Raw JSON → Form (edit bigTitle) → Raw JSON` round-trips with zero dropped keys; `jsonrepair` flow remained intact on both routes. |
| REQ-10 | `carousel-maker-ui/src/components/TabbedSlideEditor.tsx` (`handleModeSelect`, `blockedSnapshot`), `carousel-maker-ui/src/utils/slideFormHelpers.ts` (`validateSwitchToFormMode`) | `node --test` (`validateSwitchToFormMode`); live headless Chrome CDP (`verify_story3.mjs`) | Malformed JSON (`{"slide1": {"bigTitle": "Broken",}}` on Classic Studio and `{"slide1": {bad}` on Auto-Generate) blocked switching to `Form`, kept `Raw JSON` active, preserved the draft, displayed `"Fix or auto-repair JSON before switching to Form mode."` with `Auto-Repair JSON`, and cleared stale guard errors on preset switch / Clear. |
| REQ-12 | `carousel-maker-ui/src/utils/slideFormHelpers.ts` (`DEFAULT_EDITOR_MODE = 'form'`), `carousel-maker-ui/src/App.tsx`, `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx` | `node --test` (`parseEditorMode`); live headless Chrome CDP (`verify_story3.mjs`) | With empty `localStorage`, both Classic Studio (`/`) and Auto-Generate (`/auto`) opened in `Form` mode with Slide 1 (`S1`) tab active. Corrupt saved `jsonInput` safely forces `Raw JSON` on load without clobbering the saved mode preference. |
| INV-2 | `carousel-maker-ui/src/components/TabbedSlideEditor.tsx`, `carousel-maker-ui/src/components/EditorPanel.tsx`, `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx` | Code inspection + live headless Chrome CDP on `/` and `/auto` | Both Classic Studio and Auto-Generate share `TabbedSlideEditor` and `slideFormHelpers.ts`; `insta-api`, `renderer`, and `AppRouter.tsx` are untouched. |
| INV-3 | `carousel-maker-ui/src/App.tsx` (`STORAGE_KEYS`), `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx` (`AUTO_STORAGE_KEYS`), `carousel-maker-ui/src/components/TabbedSlideEditor.tsx` (`jsonTextareaId`) | Code inspection + live headless Chrome CDP | Existing `localStorage` keys, `CarouselData` schema, `#json-input`, `#auto-json-input`, and `#slide-1`..`#slide-5` IDs are preserved. Only additive keys (`carousel-maker-ui:editorMode` and `carousel-maker-ui:auto:editorMode`) were introduced. |
| INV-4 | `carousel-maker-ui/src/index.css` | `npm run lint` (`oxlint`) + live headless Chrome CDP preset check | `oxlint` reported `0 warnings and 0 errors` (29 files). Live preset check showed `0` `.slide-overflow-badge` elements for `cobra`, `Carbonyl`, and `chromem-go`. |
| OKR-3 | `carousel-maker-ui/src/components/TabbedSlideEditor.tsx`, `carousel-maker-ui/src/utils/slideFormHelpers.ts` | `node --test` + live headless Chrome CDP | Creators can edit Slides 1–5 without hand-editing raw JSON, round-trip cleanly with `Raw JSON`, and rely on the invalid-JSON guard on both routes with `0` console/page errors. |

## Verification Commands

- `node --test` (in `.worktrees/story-3/carousel-maker-ui`): exited `0` (`48 pass, 0 fail`, 14 suites)
- `npx tsc --noEmit` (in `.worktrees/story-3/carousel-maker-ui`): exited `0`
- `npm run lint` (`oxlint`, in `.worktrees/story-3/carousel-maker-ui`): exited `0` (`0 warnings and 0 errors`, 29 files)
- `npm run build` (`vite build`, in `.worktrees/story-3/carousel-maker-ui`): exited `0` (`dist/assets/index-DDph47kN.js 435.42 kB`)
- Live headless Chrome CDP on `vite preview` (`verify_story3.mjs`, including post-review assertions): printed `ALL_STORY_3_BROWSER_CHECKS_PASSED` with `0` console errors and `0` page errors.

## Review

- **Level:** `medium` (fresh read-only `research` subagent; session model fallback, no custom `review_model` set).
- **Verdict:** 0 critical/blocking defects; 2 medium and 1 low finding confirmed and fixed in one pass:
  1. **[Medium]** Stale `localGuardError` / `switchBlockedMessage` persisted after external `jsonInput` resets (Clear / Generate JSON / Preset switch) — replaced with `blockedSnapshot: { input, error, message } | null` rendered only when `blockedSnapshot.input === jsonInput`. Verified live on both Classic Studio preset switch and Auto-Generate Clear.
  2. **[Medium]** `ArrowLeft` / `ArrowRight` on focused `S1`–`S5` tabs bubbled to the Instagram Swiper `window` keydown listener — added `e.stopPropagation()` in `handleTabKeyDown`. Verified live in Instagram Swiper mode (`ArrowRight` on `S1` moves form tab to `S2` while keeping simulator on `Slide 1 of 5`).
  3. **[Low]** Stale `Slide Data (JSON)` label in `AutoGeneratorPage` empty state and clear confirmation dialog — updated copy to reference `Slide Content` (`Form` / `Raw JSON`).
  4. Also guarded numeric `setNumber` against `e.target.validity.badInput` so incomplete numeric typing never deletes the field.
- **Rejected findings:** None.
- **Coverage note:** Isolated git worktree branch `feat/story-3-tabbed-form-editor` created from `b5c6541` so Story 2's uncommitted changes in the main working tree were never touched. Story 3 does not modify `src/types/carousel.ts`, `SlideWrapper.tsx`, `Slide1..5.tsx`, `exportCarousel.ts`, or `slideHelpers.ts`.

## PM Sign-Off

- **Date:** 2026-12-25
- **Reviewer:** John (Product Manager)
- **Decision:** Approved — `status: done`
- **Basis:** `REQ-08`, `REQ-09`, `REQ-10`, `REQ-12`, `INV-2`–`INV-4`, and `OKR-3` verified via unit tests, live headless Chrome CDP (`verify_story3.mjs`), all medium-review findings fixed, and post-merge combined checks on `main` (`f2b1586`: `53/53` tests, `tsc --noEmit`, `oxlint` 0 warnings/errors, `vite build`).
- **Post-merge note:** After `9a45148` resolved merge conflicts in `App.tsx` and `AutoGeneratorPage.tsx`, automated checks (`53/53` tests, `tsc`, `oxlint`, `vite build`) passed on `main` (`f2b1586`). A quick manual browser smoke test of `Form`/`Raw JSON` + `4:5` toggle together isn't recorded yet; worth doing once after pulling `main`.
