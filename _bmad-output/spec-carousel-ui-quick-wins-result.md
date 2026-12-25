---
title: "Carousel Maker UI — 3 High-ROI Visual & Export Quick Wins"
ticket: ""
source: "_bmad-output/spec-carousel-ui-quick-wins.md"
status: built
interactive: true
review: "medium"
review_model: "inherit (research subagent)"
baseline_revision: "1bc10895b5dd83ec2c9d19a08cdb20601320c212"
---

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| :--- | :--- | :--- | :--- |
| INV-1 | `carousel-maker-ui/src/components/Slides/SlideWrapper.tsx:138-169`, `carousel-maker-ui/src/index.css:628-715` | `node verify-ui.mjs` (`vite preview` + headless Chrome CDP + real `html2canvas` click) | `.slide-toolbar`, `.slide-overflow-badge`, and `.slide-download-btn` sit outside `#slide-N` and `#slide-N-wrap` across all 5 slides (`hasButtonInsideSlide: false`, `hasBadgeInsideSlide: false`, `exportedDims: { w: 1080, h: 1080 }`, `downloadedFile: "fastapi_slide_1_25-12-2026.png"`). |
| INV-2 | `carousel-maker-ui/src/components/Slides/Slide1.tsx:1-293`, `Slide5.tsx:1-85`, `SlideWrapper.tsx:1-172` | `node verify-ui.mjs` + `npx tsc --noEmit` + `npm run build` | Both `App.tsx` and `AutoGeneratorPage.tsx` share `Slide1`, `Slide5`, `CodeBlock`, and `SlideWrapper`; `/auto` route mounts with `0` console/runtime errors; `insta-api` untouched. |
| INV-3 | `carousel-maker-ui/src/utils/slideHelpers.ts:62-91`, `carousel-maker-ui/src/components/Slides/Slide1.tsx:139-165` | `node --test tests/slideHelpers.test.ts` + `node verify-ui.mjs` | Invalid protocols (`javascript:`, `data:`, `file:`, `ftp:`), relative/malformed URLs, and non-strings return `null` and fall back to initials. Live Chrome check loaded `http://127.0.0.1:4173/slide1-bg.jpg` (`complete: true, natW: 1020`), rejected `javascript:alert(1)`, and swapped `http://127.0.0.1:1/broken.png` via `onError` to initials (`s1Initials: 3`); `html2canvas` export succeeded with `0` console/runtime errors. |
| INV-4 | `carousel-maker-ui/src/index.css:865-877,1730-1769`, `carousel-maker-ui/src/components/Slides/Slide5.tsx:36` | `npm run lint` + `node verify-ui.mjs` | `oxlint`: `0 warnings and 0 errors` (24 files). Live Chrome summaries: `cobra: []`, `Carbonyl: []`, `chromem-go: []` (zero overflow badges across Slides 1–5; `chromem-go` Slide 1 hero `ch: 647, sh: 647`). |
| REQ-01 | `carousel-maker-ui/src/index.css:1738-1747` | `node verify-ui.mjs` | `.s5-quickstart` computes `white-space: pre-wrap; overflow-wrap: anywhere;`; 81-char command wraps to `2` client rects (`offsetH: 52px`) and 127-char command wraps to `3` rects (`offsetH: 74px`) with `scrollWidth === clientWidth`. |
| REQ-02 | `carousel-maker-ui/src/utils/slideHelpers.ts:31-48`, `carousel-maker-ui/src/components/Slides/CodeBlock.tsx:25`, `carousel-maker-ui/src/components/Slides/Slide5.tsx:17,45-50` | `node --test tests/slideHelpers.test.ts` + `node verify-ui.mjs` | `Slide5` omits hardcoded `language="go"` and derives tab labels: Go -> `main.go`, Python (including dotted `from ... import`, `async def`, and `# Setup client` before `from`) -> `main.py`, bash -> `setup.sh`. |
| REQ-03 | `carousel-maker-ui/src/components/Slides/Slide5.tsx:14` | `node verify-ui.mjs` | Omitting `slide5.headline` renders `"Get Started in Seconds."`. |
| REQ-04 | `carousel-maker-ui/src/types/carousel.ts:16` | `npx tsc --noEmit` | `Slide1Data` declares optional `contributorAvatars?: string[]` matching `insta-api/src/main/java/com/instaworkflow/api/dto/CarouselData.java:60`. |
| REQ-05 | `carousel-maker-ui/src/components/Slides/Slide1.tsx:139-165`, `carousel-maker-ui/src/index.css:1362-1369` | `node --test tests/slideHelpers.test.ts` + `node verify-ui.mjs` | Renders up to 4 circular `<img>` elements with `crossOrigin="anonymous"`, `referrerPolicy="no-referrer"`, `alt=""`; invalid/missing/errored slots fall back to initials badges. |
| REQ-06 | `carousel-maker-ui/src/utils/slideHelpers.ts:15-23,50-60`, `carousel-maker-ui/src/components/Slides/Slide1.tsx:249-252` | `node --test tests/slideHelpers.test.ts` + `node verify-ui.mjs` | `Python` -> `Python 97.2%`, `Go (golang)` -> `Go 98.7%`, unmatched/missing/substring (`Modern CLI Framework`, `Google`, `Mongo`) -> `Primary`. |
| REQ-07 | `carousel-maker-ui/src/components/Slides/SlideWrapper.tsx:138-169`, `carousel-maker-ui/src/index.css:628-715` | `node verify-ui.mjs` | Download PNG button sits in `.slide-toolbar` below `.slide-scale-frame`; Slide 1 Star pill `bottom: 313.28px` vs button `top: 722.70px` (`s1BtnOverlapsStar: false`). |
| REQ-08 | `carousel-maker-ui/src/components/Slides/SlideWrapper.tsx:58-87`, `carousel-maker-ui/src/utils/slideHelpers.ts:93-95`, `carousel-maker-ui/src/index.css:865-877,1175-1185` | `node --test tests/slideHelpers.test.ts` + `node verify-ui.mjs` | Measures `.slide-content, .github-hero-center` (or `#slide-N`) via `ResizeObserver`, content-change effect, `requestAnimationFrame`, and `document.fonts.ready`. 32-line Slide 3 triggers `Overflow — trim text` (`targetScrollH: 995 > 797`) and clears when shortened; oversized Slide 1 `about` triggers `Overflow — trim text` (`s1HeroSH: 651 > 647`). |

### Post-edit Checks

- `node --test tests\instaApi.test.ts tests\slideHelpers.test.ts` -> exit `0` (`27/27` pass, `8` suites)
- `npx tsc --noEmit` -> exit `0`
- `npm run lint` (`oxlint`) -> exit `0` (`0` warnings, `0` errors across `24` files)
- `npm run build` (`vite build`) -> exit `0`
- Live `vite preview` + headless Chrome CDP (`verify-ui.mjs`) -> exit `0` (`0` console/runtime errors)

## Review

- **Level:** `medium` (one fresh independent `research` subagent on `inherit` session model; no custom reviewer target configured)
- **Verdict:** 3 confirmed findings fixed in one pass and re-verified clean.
  1. **[Medium — Fixed]** `chromem-go` preset Slide 5 overflowed by 16px (`813 > 797`) once `.code-block` got `flex-shrink: 0` (violating `INV-4`). Tightened Slide 5 layout spacing in `Slide5.tsx:36` and `index.css:1730-1769` (`.s5-content { gap: 16px; }`, `.s5-quickstart { padding: 14px 18px; }`, `.s5-card { padding: 14px 18px; gap: 8px; }`) without changing preset data. Re-verified `SUMMARY chromem-go overflow slides: []`.
  2. **[Low — Fixed]** Slide 1 `.github-hero-center` had `overflow: visible`, so overflowing hero text collided with the Contributors card before `#slide-1.scrollHeight` exceeded `1080`. Added `overflow: hidden` to `.github-hero-center` and updated `SlideWrapper.tsx:62` to measure `.slide-content, .github-hero-center` (falling back to `#slide-N`). Re-verified oversized Slide 1 triggers `Overflow — trim text` (`s1HeroSH: 651 > 647`) while all 3 presets stay clean.
  3. **[Low — Fixed]** `detectCodeLanguage` checked `# (Heavy|Setup|Install)` before Python and disallowed dotted module paths / `async def`. Reordered checks and updated the Python regex in `slideHelpers.ts:31-42` with matching unit tests in `slideHelpers.test.ts:14-27`.
- **Coverage gaps:** Live `html2canvas` export verification tested a same-origin CORS-clean image (`slide1-bg.jpg`) and a broken/rejected URL fallback; testing a cross-origin third-party avatar host with CORS headers was not performed offline (`NO_EXTERNAL_NETWORK`).
- **Rejected findings:** None.
- **Ruling:** Added `flex-shrink: 0` to `.code-block` and `.s2-card` - without it, flexbox silently compressed and clipped overflowing code blocks so `.slide-content.scrollHeight` stayed equal to `clientHeight` - cost if wrong: none observed; all 3 presets render with zero overflow badges.
