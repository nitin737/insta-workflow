---
title: "Export carousel as a single ZIP or PDF bundle"
ticket: "1"
status: done
interactive: true
review: "medium"
baseline_revision: "5d6010b1a8a27b022437b18930bd0a957a1d452d"
---

# Export carousel as a single ZIP or PDF bundle — Result

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| REQ-01 | `carousel-maker-ui/src/utils/exportCarousel.ts:285-316`, `carousel-maker-ui/src/App.tsx:307-339`, `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx:371-403` | `node --test` (`tests/exportCarousel.test.ts`); live headless Chrome CDP on `vite preview` | Unit test passed (ZIP contains 5 PNGs with valid PNG magic bytes + `caption.txt`). Live Classic Studio downloaded `cobra_25-12-2026.zip` (6 entries: 5× `1080×1080` PNG + `caption.txt`). Live Auto-Generate downloaded `auto_cobra_25-12-2026.zip` (6 entries: 5× `1080×1080` PNG + `caption.txt`), even with `#slide-1` hidden on the narrow-screen `editor` tab. |
| REQ-01 (no caption) | `carousel-maker-ui/src/utils/exportCarousel.ts:224-227` | `node --test` (`REQ-01 (no caption)`) | Passed: ZIP contained exactly 5 entries and omitted `caption.txt` for whitespace/`#`-only caption and hashtags. |
| REQ-02 | `carousel-maker-ui/src/utils/exportCarousel.ts:231-263`, `carousel-maker-ui/src/utils/exportCarousel.ts:318-343` | `node --test` (`createPdfDocument and exportCarouselAsPdf`); live headless Chrome CDP on `vite preview` | Unit test passed (5 pages sized to `1080×1080` and `1080×1350`, `%PDF-` header). Live Classic Studio downloaded `cobra_25-12-2026.pdf` (5 pages) and Auto-Generate downloaded `auto_cobra_25-12-2026.pdf` (5 pages). |
| REQ-03 | `carousel-maker-ui/src/utils/exportCarousel.ts:189-203`, `carousel-maker-ui/src/utils/exportCarousel.ts:270-343`, `carousel-maker-ui/src/App.tsx:329-339`, `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx:393-403` | `node --test` (`REQ-03` tests for capture failure, `toBlob` failure, and `toDataURL` failure); live pre-fix mobile-tab repro | Unit tests passed: Slide 3 capture failure aborted before building/downloading any archive or PDF and threw `SlideExportError` (`Failed to export slide 3: ...`). Pre-fix live Auto-Generate run also confirmed alert banner displayed exact failing slide and message (`Failed to export slide 1: ...`) with controls restored. |
| REQ-04 | `carousel-maker-ui/src/App.tsx:10-20`, `carousel-maker-ui/src/App.tsx:287-305`, `carousel-maker-ui/src/utils/exportCarousel.ts:265-283` | Code inspection (`App.tsx` no longer imports `html2canvas`); live headless Chrome CDP | Classic Studio and Auto-Generate both call `exportSlideElementAsPng`. Live single-slide PNG downloads produced `cobra_slide_1_25-12-2026.png` (`1080×1080`) and `auto_cobra_slide_1_25-12-2026.png` (`1080×1080`). |
| REQ-11 | `carousel-maker-ui/src/components/EditorPanel.tsx:180-224`, `carousel-maker-ui/src/App.tsx:207-254`, `carousel-maker-ui/src/types/carousel.ts:68-71` | Live headless Chrome CDP on `vite preview` | Editing `#caption-input` and `#hashtags-input` updated `#json-input` live (`caption: "Cobra makes Go CLIs simple."`, `hashtags: ["golang","cli","cobra"]`), enabled `Copy Post Text`, and bundled matching `caption.txt` (`Cobra makes Go CLIs simple.\n\n#golang #cli #cobra`) inside the `.zip`. |
| INV-1 | `carousel-maker-ui/src/utils/exportCarousel.ts:144-187` | Code inspection + live `1080×1080` PNG/ZIP/PDF checks | `captureSlideElementCanvas` targets `#slide-N` only, excluding `.slide-toolbar`. |
| INV-2 | `carousel-maker-ui/src/components/ExportBundleButtons.tsx`, `carousel-maker-ui/src/components/Header.tsx`, `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx` | Code inspection + live Classic Studio & Auto-Generate CDP checks | Both routes share `ExportBundleButtons` and `exportCarousel.ts`; `insta-api` is unmodified. |
| INV-3 | `carousel-maker-ui/src/utils/exportCarousel.ts:34-38`, `carousel-maker-ui/src/App.tsx:33-39` | `node --test` + live filename verification | `#slide-1`..`#slide-5` IDs, `localStorage` keys, and single-slide filename pattern (`<base>_slide_<n>_<DD-MM-YYYY>.png`) preserved. |
| INV-4 | `carousel-maker-ui/src/constants/presets.ts:241-257` | `npm run lint` (`oxlint`) + live preset overflow check | `oxlint` passed with `0` warnings and `0` errors. Live overflow badges after trimming `chromem-go` Slide 5: `cobra` = `0`, `Carbonyl` = `0`, `chromem-go` = `0`. |
| OKR-1 | `carousel-maker-ui/src/utils/exportCarousel.ts`, `carousel-maker-ui/src/components/ExportBundleButtons.tsx` | Live headless Chrome CDP on `vite preview` | 1 `.zip` download (5 PNGs + `caption.txt`) and 1 5-page `.pdf` download per action on both routes with `0` console/page errors. |

## Verification Commands

- `node --test` (in `carousel-maker-ui`): exited `0` (`38 pass, 0 fail`, 11 suites)
- `npx tsc --noEmit` (in `carousel-maker-ui`): exited `0`
- `npm run lint` (`oxlint`, in `carousel-maker-ui`): exited `0` (`0 warnings and 0 errors`, 26 files)
- `npm run build` (`vite build`, in `carousel-maker-ui`): exited `0` (`jszip.min`, `jspdf.es.min`, and `html2canvas` code-split into async chunks; main chunk `410.50 kB`)
- Live headless Chrome CDP on `vite preview`: Classic Studio and Auto-Generate ZIP, PDF, and single-slide PNG checks exited `0` with `0` console errors and `0` page errors.

## Review

- **Level:** `medium` (fresh read-only `research` subagent; session model fallback, no custom `review_model` set).
- **Verdict:** 0 critical/blocking defects; 3 low-severity findings confirmed and fixed in one pass:
  1. `isSingleExporting` did not disable `ExportBundleButtons` — added `disabled?: boolean` to `HeaderProps`, forwarded from `App.tsx` (`isSingleExporting`) and `AutoGeneratorPage.tsx` (`!data || isSingleExporting`).
  2. `exportSlideElementAsPng` did not wrap `canvasToPngBlob` errors in `SlideExportError` — wrapped with `formatSlideExportError(slideIndex, err)`.
  3. Classic Studio `Copy Post Text` clipboard errors rendered in the top repo-link box instead of the caption card — added dedicated `captionCopyError` rendered inside `.caption-editor-card`.
- **Additional live fix:** Unhide `.preview-area` (`display: flex`) and size `.slide-scale-frame` to `${width}px × ${height}px` inside `captureSlideElementCanvas`'s `onclone` so exporting succeeds even on narrow viewports where `mobileTab === 'editor'` hides the preview pane. Also increased `URL.revokeObjectURL` delay from `1000ms` to `10000ms`.
- **Rejected findings:** None.
- **Coverage note:** Mobile header wrapping (`320px–375px` with two buttons side-by-side in `.header-actions`) was not visually screenshot-checked.

## Follow-ups (Resolved)

- **Pre-existing overflow on `chromem-go` preset (`Slide 5`):** Trimmed `chromem-go.slide5` (`minimalSetup`, `resources` labels, and `ctas` copy) in `carousel-maker-ui/src/constants/presets.ts:241-257` to match `cobra`/`Carbonyl` length and re-verified `0` overflow badges across all three presets in live headless Chrome CDP (`node --test`, `tsc --noEmit`, `oxlint`, `vite build`, and live Auto-Generate export checks all exited `0`).

## PM Sign-Off

- **Date:** 2026-12-25
- **Reviewer:** John (Product Manager)
- **Decision:** Approved — `status: done`
- **Basis:** `REQ-01`, `REQ-02`, `REQ-03`, `REQ-04`, `REQ-11`, `INV-1`–`INV-4`, and `OKR-1` all have recorded passing proof (`node --test` 38/38, `tsc --noEmit`, `oxlint` 0 warnings/errors, `vite build`, live headless Chrome CDP checks across Classic Studio & Auto-Generate, and 3 low-severity review fixes closed).
- **Accepted non-blocking caveat:** Mobile header wrapping at `320px–375px` (`.header-actions` with two export buttons side-by-side) was not visually screenshot-checked; verify opportunistically when checking mobile layouts in Story 2/3.
