---
title: "Toggle 4:5 portrait mode (1080×1350) for preview and export"
ticket: "2"
status: done
interactive: true
review: "medium"
baseline_revision: "b5c654103822c389c05b047857b1737ee4fccbb2"
---

# Toggle 4:5 portrait mode (1080×1350) for preview and export — Result

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| REQ-05 | `carousel-maker-ui/src/utils/slideHelpers.ts:3-34`, `carousel-maker-ui/src/components/AspectRatioToggle.tsx`, `carousel-maker-ui/src/components/Slides/SlideWrapper.tsx:38-123`, `carousel-maker-ui/src/index.css:612-637`, `carousel-maker-ui/src/App.tsx:48,116-117,155,488-491,516`, `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx:72,126-127,233,739-742,772` | `node --test tests/*.test.ts` (`aspect ratio helpers`); live headless Chrome CDP on `vite preview` | Unit tests passed (default `1:1`, exact rejection of invalid values, `1080×1080` and `1080×1350` labels). Live Classic Studio defaulted to `1:1` (`1080px×1080px`, `frameW=444`, `frameH=444`); toggling to `4:5` updated all 5 slides to `1080px×1350px` (`frameAspect=1.25`, `Toggle Actual Size (1080×1350)`), actual-size frame rendered `1080×1350`, and reloading persisted `4:5` (`carousel-maker-ui:aspectRatio`). Live Auto-Generate (`/auto`) defaulted to `1:1`, toggled to `4:5`, persisted across reload (`carousel-maker-ui:auto:aspectRatio`), and rendered `0` overflow badges. |
| REQ-06 | `carousel-maker-ui/src/utils/exportCarousel.ts:183-198`, `carousel-maker-ui/src/App.tsx:307-363`, `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx:368-425` | `node --test tests/*.test.ts` (`REQ-06` ZIP & PDF tests); live headless Chrome CDP on `vite preview` | Unit tests passed: `4:5` forwarded `{ width: 1080, height: 1350 }` for all 5 slides to ZIP and PDF capture and generated 5 PDF pages with `MediaBox [0 0 810. 1012.5]`. Live Classic Studio `4:5` exported `cobra_slide_1_25-12-2026.png` (`1080×1350`), `cobra_25-12-2026.zip` (5× `1080×1350` PNGs), and `cobra_25-12-2026.pdf` (5 pages, 5 portrait MediaBoxes). Classic Studio `1:1` exported `cobra_slide_1_25-12-2026.png` (`1080×1080`). Auto-Generate `4:5` exported `cobra_slide_1_25-12-2026.png` (`1080×1350`). |
| REQ-07 | `carousel-maker-ui/src/components/Slides/SlideWrapper.tsx:64-100` | `node --test tests/*.test.ts` (`hasElementOverflow`); live headless Chrome CDP on `vite preview` | Unit test passed (`1050px` fits `1140px` and overflows `870px`). Live Slide 3 with expanded `beforeCode`/`afterCode` showed `scrollH=1065, clientH=1064, badges=[]` in `4:5`; switching `4:5` → `1:1` immediately showed `scrollH=930, clientH=794, badges=["Slide 3"]` with `insideSlide=0` (badge external to `#slide-3`). |
| INV-1 | `carousel-maker-ui/src/components/AspectRatioToggle.tsx`, `carousel-maker-ui/src/components/Slides/SlideWrapper.tsx:117-123` | Code inspection + live `html2canvas` exports | `AspectRatioToggle` lives in `.preview-header`; `data-aspect-ratio` and CSS vars sit on `.slide-scale-frame`; toolbar/overflow badge stay outside `#slide-N`. |
| INV-2 | `carousel-maker-ui/src/components/AspectRatioToggle.tsx`, `carousel-maker-ui/src/App.tsx`, `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx` | Code inspection + live `/` and `/auto` CDP checks | Classic Studio and Auto-Generate share `AspectRatioToggle`, `slideHelpers.ts`, `SlideWrapper.tsx`, and `exportCarousel.ts`; `AppRouter.tsx` and `insta-api` are unchanged. |
| INV-3 | `carousel-maker-ui/src/App.tsx:48`, `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx:72`, `carousel-maker-ui/src/utils/slideHelpers.ts:10` | Code inspection + live reload checks | Default remains `'1:1'`; existing `localStorage` keys and `#slide-1`..`#slide-5` IDs preserved; new keys follow `carousel-maker-ui:aspectRatio` and `carousel-maker-ui:auto:aspectRatio`. |
| INV-4 | `carousel-maker-ui/src/constants/presets.ts`, `carousel-maker-ui/src/index.css` | `npm run lint` (`oxlint`) + live preset overflow check | `oxlint` passed with `0` warnings and `0` errors. Live overflow counts: `cobra` (`4:5`=0, `1:1`=0), `Carbonyl` (`4:5`=0, `1:1`=0), `chromem-go` (`4:5`=0, `1:1`=0). |
| OKR-2 | All files above + `carousel-maker-ui/DESIGN.md:49` | Unit tests + live headless Chrome CDP across Classic Studio & Auto-Generate | Both `1:1` (`1080×1080`) and `4:5` (`1080×1350`) preview/export work with persistence, live overflow re-check, `0` preset overflows, and `0` console/page errors. |

## Verification Commands

- `node --test tests/*.test.ts` (in `carousel-maker-ui`, post-`DESIGN.md` edit): exited `0` (`43 pass, 0 fail`, 12 suites)
- `npx tsc --noEmit` (in `carousel-maker-ui`, post-`DESIGN.md` edit): exited `0`
- `npm run lint` (`oxlint`, in `carousel-maker-ui`, post-`DESIGN.md` edit): exited `0` (`0 warnings and 0 errors`, 27 files)
- `npm run build` (`vite build`, in `carousel-maker-ui`, post-`DESIGN.md` edit): exited `0` (`684ms`)
- Live headless Chrome CDP on `vite preview`: exited with `0` console/page errors and all Story 2 assertions passing (classic `1:1`/`4:5` toggle + reload persistence + actual-size `1080×1350` + all 3 presets `0` overflows in both ratios + `REQ-07` Slide 3 transition + Classic `4:5` PNG/ZIP/PDF & `1:1` PNG + Auto-Generate `4:5` persist & PNG + `375px` mobile header/toggle check).

## Review

- **Level:** `medium` (fresh read-only `research` subagent; session model fallback, no custom `review_model` set).
- **Verdict:** 0 Critical/High/Medium defects; 1 low-severity doc drift fixed and 1 informational coverage note:
  1. `carousel-maker-ui/DESIGN.md:49` — updated `carousel-frame.height` comment to document both `1:1` (`1080px`, default) and `4:5` (`1350px` portrait).
  2. Informational note: `captureSlideElementCanvas` `onclone` style mutations and `exportSlideElementAsPng` dimension forwarding are verified by the live headless Chrome CDP run rather than jsdom unit tests.
- **Rejected findings:** None.

## Notes & Follow-ups (Resolved)

- Mobile `375×812` screenshot confirmed the Story 1 header buttons (`Export PDF` 166px, `Export ZIP` 165px) and the new `1:1 | 4:5` toggle (`343×39px`) wrap cleanly with zero overlap.
- **Fixed mobile horizontal overflow (`carousel-maker-ui/src/index.css`):** Added `min-width: 0` on `.slide-slot` and `.slide-card-shell` and changed `@media (max-width: 1024px) .carousel-grid` from `grid-template-columns: 1fr` to `minmax(0, 1fr)` so `SlideWrapper`'s `ResizeObserver` shrinks frames below the initial `410px` (`0.38 × 1080`) scale on narrow screens. Re-verified with `node --test` (`43/43`), `tsc --noEmit`, `oxlint` (`0` warnings/errors), `vite build`, and live headless Chrome CDP screenshots: `375px` `1:1` (`scrollW=375`, frame `343×343`), `375px` `4:5` (`scrollW=375`, frame `343×429`), and `320px` `4:5` (`scrollW=320`, frame `288×360`).

## PM Sign-Off

- **Date:** 2026-12-25
- **Reviewer:** John (Product Manager)
- **Decision:** Approved — `status: done`
- **Basis:** `REQ-05`, `REQ-06`, `REQ-07`, `INV-1`–`INV-4`, and `OKR-2` verified via unit tests, live headless Chrome CDP across Classic Studio & Auto-Generate, `375px`/`320px` mobile checks (also closing Story 1's mobile header wrapping caveat), `DESIGN.md` doc sync, and post-merge combined checks on `main` (`f2b1586`: `53/53` tests, `tsc --noEmit`, `oxlint` 0 warnings/errors, `vite build`).
- **Accepted non-blocking caveat:** `captureSlideElementCanvas` `onclone` style mutations and `exportSlideElementAsPng` dimension forwarding are covered by live Chrome CDP rather than jsdom unit tests.
