---
title: "Persist named drafts in IndexedDB with Save, Save as New, and Reopen on / and /auto"
ticket: "1"
status: built
interactive: true
review: "medium"
baseline_revision: "12566ecfa5d3d62bbccf014a4c69cc710541ac95"
---

# Persist named drafts in IndexedDB with Save, Save as New, and Reopen on / and /auto — Result

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E01-REQ-01 | `carousel-maker-ui/src/utils/draftStore.ts:242-279`, `carousel-maker-ui/src/components/DraftLibraryBar.tsx` | `node --test` (`saves named drafts with full schema...`); live Chrome CDP | Stored `CarouselDraft` v1 record with trimmed name, `brandKitId: null`, `data.slides` pass-through; live save on `/` persisted `Cobra Live Test` to `IndexedDB`. |
| E01-REQ-02 | `carousel-maker-ui/src/utils/draftStore.ts:281-345`, `carousel-maker-ui/src/hooks/useDraftLibrary.ts` | `node --test` (`updates active draft in place...`, `updates draft topic...`) | Same `id` updated atomically in place; `pillar`/`tone` preserved from `/`; `topic` updates when `data.topic` or `slide1.owner`/`repo` changes; `Save as New` forks distinct `id`. |
| E01-REQ-03 | `carousel-maker-ui/src/App.tsx`, `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx` | Live Chrome CDP (`AUTO_OPENED`) | Opening Classic draft `Cobra Live Test` on `/auto` restored `handle: "@saved_live"`, `4:5` (`1080×1350`), cleared `pillar`/`tone` to `""`, and showed `dirtyPill: false`. |
| E01-REQ-08 | `carousel-maker-ui/src/utils/draftStore.ts`, `carousel-maker-ui/src/components/DraftLibraryBar.tsx` | `node --test` (`surfaces corrupt records...`, `reports UNAVAILABLE cleanly...`) | Corrupt records throw `CORRUPT` without wiping data until explicit `clearAll()`; missing `IndexedDB` throws `UNAVAILABLE`; legacy `localStorage` keys remain unchanged. |
| E01-REQ-09 | `carousel-maker-ui/src/utils/draftStore.ts`, `carousel-maker-ui/src/hooks/useDraftLibrary.ts` | `node --test` (`aborts quota/write failures...`, mock IDB `QuotaExceededError`) | Failed `readwrite` transaction rejects with `QUOTA` leaving previously saved drafts intact; `onversionchange`/`onclose` clears cached `dbPromise`. |
| E01-REQ-10 | `carousel-maker-ui/src/App.tsx`, `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx`, `carousel-maker-ui/src/components/DraftLibraryBar.tsx` | `node --test` (`computeDraftSignature`); code inspection | Unsaved-change `window.confirm` wired on open draft (including dirty active draft), preset switch, `/auto` **Clear**, and `/auto` **Generate JSON**; modal stays open on cancel/failure. |
| E01-REQ-11 | `carousel-maker-ui/src/utils/draftStore.ts` (`importCarouselDraft`) | `node --test` (`supports importCarouselDraft (E04 contract)...`) | Creates `source: 'imported'` draft with defaults and preserved `slides`; rejects non-object payloads with `VALIDATION`. |
| E01-REQ-12 (OKR-1) | `carousel-maker-ui/src/utils/draftStore.ts`, `carousel-maker-ui/src/hooks/useDraftLibrary.ts` | `node --test` (simulated reload); live Chrome CDP hard reload + `/` → `/auto` | Hard reload restored `1 draft` / `Cobra Live Test` with exact `IndexedDB` row (`4:5`, `@saved_live`, `brandKitId: null`, `source: 'classic'`). |
| E01-REQ-13 | `carousel-maker-ui/src/components/DraftLibraryBar.tsx`, `carousel-maker-ui/src/App.tsx`, `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx` | Live Chrome CDP (`INVALID_JSON_GUARD`) | Entering `{broken json` disabled both **Save** and **Save as New** and showed `Fix or auto-repair JSON before saving a draft.` |
| INV-1 | `carousel-maker-ui/src/App.tsx`, `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx`, `carousel-maker-ui/src/types/carousel.ts` | Full suite (`87/87` pass) + `tsc` + `oxlint` + `vite build` | Existing routes, `localStorage` keys, `1:1`/`4:5` exports, and legacy 5-slide payloads unchanged. |
| INV-2 | `carousel-maker-ui/src/components/DraftLibraryBar.tsx`, `carousel-maker-ui/src/styles/drafts.css` | Live Chrome CDP (`!document.querySelector('#slide-1 .draft-library-card')`) | Draft library renders in `.editor-panel` with modals portaled to `document.body`; zero UI chrome inside `#slide-N`. |
| INV-4 / INV-5 | `carousel-maker-ui/src/utils/draftStore.ts` | Code inspection + `node --test` | Zero credentials or backend calls; draft store operates fully browser-locally. |

## Verification Commands

- `node --test` (in `carousel-maker-ui`): exited `0` (`87 pass, 0 fail, 25 suites`)
- `tsc --noEmit` (in `carousel-maker-ui`): exited `0`
- `npm run lint` (`oxlint`, in `carousel-maker-ui`): exited `0` (`0 warnings and 0 errors`, 39 files)
- `npm run build` (`vite build`, in `carousel-maker-ui`): exited `0` (`809ms`)
- Live headless Chrome CDP (`verify_drafts_cdp.mjs` against `vite preview`): exited `0`, `LIVE_CDP_CHECK=PASS`, `0` console errors, `0` page errors

## Review

- **Level:** `medium` (fresh read-only `research` subagent; session model fallback — no custom `review_model` configured).
- **Verdict:** 0 critical/blocking defects; 6 confirmed findings fixed in one pass and re-verified:
  1. `[MEDIUM]` Reset `pillar`/`tone` to `""` when opening drafts without them on `/auto`, added empty `Default (Educational)` option on Tone select, and omitted blank `pillar`/`tone` in `computeDraftSignature` (eliminating false `Unsaved` pills).
  2. `[MEDIUM]` Fixed `applyDraftUpdate` so `topic` updates from `nextData` when `input.topic` is omitted (falling back to `existing.topic` only when `nextData` has no derivable topic).
  3. `[MEDIUM]` Made `createIndexedDbDraftRepository.update()` atomic inside a single `readwrite` transaction and cleared cached `dbPromise` on `db.onversionchange` / `db.onclose`.
  4. `[LOW]` Fixed `isDirty` on `/auto` to stay `true` when Raw JSON is manually cleared while `activeDraft` is set.
  5. `[LOW]` Returned `Promise<boolean>` from `onOpenDraft` so Open Draft modal closes only on successful open (not on Cancel/failure), and confirmed unsaved changes when reloading a dirty active draft.
  6. `[LOW]` Isolated post-write `repo.list()` refresh errors from committed `create`/`update` operations to avoid falsely surfacing save failures that could invite duplicate retries.
- **Rejected findings:** None.
- **Added tests:** Empty-vs-omitted `pillar`/`tone` signature equality, `topic` update on `applyDraftUpdate`, and mock `IDBFactory` single-transaction atomic `update()`, `QuotaExceededError` abort, and `onversionchange` reconnect.
- **Coverage notes:** Live browser `QuotaExceededError` / blocked-tab UI trigger was tested via unit mocks (not forced in Chromium). Live `window.confirm` cancel dialog flow was verified via code inspection + unit return contract rather than CDP dialog interception.
