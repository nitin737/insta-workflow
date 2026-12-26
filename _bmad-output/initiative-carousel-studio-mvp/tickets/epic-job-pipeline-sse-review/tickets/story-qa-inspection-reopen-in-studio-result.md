---
title: "QA score/notes, PDF link inspection, and one-click Reopen in Studio"
ticket: "2"
status: built
interactive: true
review: "medium"
baseline_revision: "9fd43982f2ff870e7fcf30a2fcc41a46fa317fb1"
---

# QA score/notes, PDF link inspection, and one-click Reopen in Studio — Result

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E04-REQ-04 | `carousel-maker-ui/src/utils/queueHelpers.ts` (`getQaScoreTone`, `getQaScoreLabel`, `getSafePdfUrl`), `carousel-maker-ui/src/pages/QueuePage.tsx` (`qa-score-badge`, `qa-notes`, `pdf-link`), `carousel-maker-ui/src/styles/queue.css` | `node --test tests/*.test.ts` (`qaInspectionReopen.test.ts`); live Chrome CDP (`QA_AND_PDF_INSPECTION_OK`) | Renders `QA 88 · Pass` (`>= 80` success), `QA 67 · Warn` (`60–79` warning), `QA 42 · Low` (`< 60` danger, including `0`), readable `qaNotes`, and `http(s)://` PDF links with `target="_blank" rel="noopener noreferrer"`; ignores `javascript:`/`data:`/`vbscript:`/`file:`/relative/malformed URLs; wraps long `errorMessage` text without horizontal card overflow. |
| E04-REQ-05 | `carousel-maker-ui/src/utils/reopenJobInStudio.ts` (`inspectJobCarouselJson`, `reopenJobInStudio`), `carousel-maker-ui/src/pages/QueuePage.tsx` (`handleReopenInStudio`, `reopeningJobsRef`) | `node --test tests/*.test.ts`; live Chrome CDP (`REOPEN_LEGACY_OK`, `REOPEN_VARIABLE_OK`) | Validates legacy `slide1`–`slide5` and variable `slides[]` payloads via `validateGeneratedCarouselPayload`, imports via `importCarouselDraft` (`source: 'imported'`), keeps `brandKitId` paired with `handle`, clears unrelated `customFileName`, writes Classic Studio `localStorage` keys atomically with rollback on error, and navigates to `/`. |
| E04-REQ-06 | `carousel-maker-ui/src/utils/reopenJobInStudio.ts` (`inspectJobCarouselJson`), `carousel-maker-ui/src/pages/QueuePage.tsx` (`disabled={!hasCarouselJson \|\| isReopening}`) | `node --test tests/*.test.ts`; live Chrome CDP (`MALFORMED_GUARD_OK`) | Missing/blank `carouselJson` disables **Reopen in Studio**; malformed or schema-invalid JSON surfaces an inline `role="alert"` error without creating a draft, mutating `localStorage`, or navigating away. |
| E04-REQ-07 | `carousel-maker-ui/src/pages/QueuePage.tsx`, `carousel-maker-ui/src/utils/queueHelpers.ts` | `node --test tests/*.test.ts` (`queueHelpers.test.ts`, `jobPipelineSse.test.ts`, `instaApi.test.ts`) | Existing `approve`, `schedule`, `publish-now`, `retry`, dry-run badges, live SSE streaming, and `/`, `/auto`, `/queue` routes remain unchanged (`INV-1`, `INV-3`). |
| INV-1 | `carousel-maker-ui/src/utils/reopenJobInStudio.ts`, `carousel-maker-ui/src/pages/QueuePage.tsx` | `node --test tests/*.test.ts`; live Chrome CDP | Existing routes, legacy 5-slide JSON, variable `slides[]`, and `insta-api` endpoint contracts remain unchanged; `importCarouselDraft` and `validateGeneratedCarouselPayload` signatures untouched. |
| INV-2 | `carousel-maker-ui/src/pages/QueuePage.tsx`, `carousel-maker-ui/src/styles/queue.css` | `node --test tests/*.test.ts` (`exportCarousel.test.ts`, `slideBlockAdapter.test.ts`) | All new UI chrome lives strictly in `/queue`; exported slide frames are untouched. |
| INV-3 | `carousel-maker-ui/src/pages/QueuePage.tsx` | `node --test tests/*.test.ts` | Reuses existing `/queue` job list, actions, and SSE hook without duplicating publishing logic. |
| INV-5 | `carousel-maker-ui/src/utils/reopenJobInStudio.ts` (atomic rollback, non-destructive guards) | `node --test tests/*.test.ts` (write/storage failure + partial-write rollback tests) | Failed IndexedDB writes, storage quota errors, or invalid JSON never corrupt saved drafts or desynchronize `activeDraftId` and `jsonInput`. |
| OKR-2 | All Story 4.1 + 4.2 files | `node --test` + `tsc --noEmit` + `oxlint` + `vite build` + live Chrome CDP | Full QA inspection (`qaScore`, `qaNotes`, safe `pdfUrl`, wrapped `errorMessage`) and one-click **Reopen in Studio** verified in tests and real headless Chrome. |

## Verification Commands

- `node --test tests/*.test.ts` (in `carousel-maker-ui`): exited `0` (`135 pass, 0 fail, 35 suites`)
- `npx tsc --noEmit` (in `carousel-maker-ui`): exited `0`
- `npm run lint` (`oxlint`, in `carousel-maker-ui`): exited `0` (`0 warnings and 0 errors`, 54 files)
- `npm run build` (`vite build`, in `carousel-maker-ui`): exited `0` (`841ms`)
- Live headless Chrome CDP (`verify_queue_4_2_cdp.mjs` against freshly built `dist/`): exited `0`, `QA_AND_PDF_INSPECTION_OK`, `MALFORMED_GUARD_OK`, `REOPEN_LEGACY_OK`, `REOPEN_VARIABLE_OK`, `CONSOLE_ERRORS []`, `LIVE_CDP_4_2=PASS`

## Review

- **Level:** `medium` (fresh read-only `research` subagent; session model fallback — no custom `review_model` configured).
- **Verdict:** `CLEAN WITH FINDINGS` (`0` `[HIGH]`, `1` `[MEDIUM]`, `2` `[LOW]`, `0` rejected). All 3 confirmed findings fixed in one pass and re-verified:
  1. `[MEDIUM]` Made `localStorage` writes in `reopenJobInStudio.ts` rollback-safe (snapshot prior values before writing; restore or `removeItem` on error) and added a partial-write rollback unit test.
  2. `[LOW]` Stopped inheriting unrelated `customFileName` from `localStorage` on reopen and cleared `CLASSIC_CUSTOM_FILENAME_STORAGE_KEY` to `''` unless explicitly passed via `options.customFileName`.
  3. `[LOW]` Read `CLASSIC_ACTIVE_BRAND_KIT_STORAGE_KEY` alongside `handle` (normalizing `DEFAULT_BRAND_KIT_ID` to `null`) so reopened drafts never drift between handle and Brand Kit tokens.
- **Coverage gaps:** None (all assigned files, callers, DTO contract, and guides verified).
- **Rulings:**
  - `Ruling:` `reopenJobInStudio` writes `CLASSIC_JSON_INPUT_STORAGE_KEY` alongside `CLASSIC_ACTIVE_DRAFT_STORAGE_KEY` before navigating to `/` — because `App.tsx` initializes canvas JSON from `localStorage` on mount rather than re-hydrating from `useDraftLibrary.activeDraft` — cost if wrong: none, matches `handleOpenDraft` in `App.tsx`.
  - `Ruling:` Cleared `CLASSIC_CUSTOM_FILENAME_STORAGE_KEY` to `''` on reopen when `options.customFileName` is omitted — prevents inheriting the previous carousel's export filename and avoids false `isDirty` on mount — cost if wrong: user must re-type a custom filename if they want one.
