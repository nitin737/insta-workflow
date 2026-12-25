---
title: "Carousel Maker UI — 3 High-ROI Visual & Export Quick Wins"
source: "UX Designer (Sally) recommendations selected by user"
references:
  - carousel-maker-ui/DESIGN.md
  - carousel-maker-ui/src/types/carousel.ts
  - carousel-maker-ui/src/components/Slides/Slide1.tsx
  - carousel-maker-ui/src/components/Slides/Slide5.tsx
  - carousel-maker-ui/src/components/Slides/SlideWrapper.tsx
  - carousel-maker-ui/src/components/Slides/CodeBlock.tsx
  - carousel-maker-ui/src/index.css
  - insta-api/src/main/java/com/instaworkflow/api/dto/CarouselData.java
---

## Intent & Invariants

Eliminate the three highest-impact silent defects in rendered `1080×1080` PNGs and preview ergonomics across both Classic Studio and Auto-Generate: (1) Slide 5 quickstart truncation and hardcoded Go snippet metadata, (2) Slide 1 hardcoded `Go` language label and missing real `contributorAvatars` rendering, and (3) unobstructed slide hover controls with a live overflow warning badge.

- **INV-1**: Exported PNGs captured from `#slide-1`..`#slide-5` shall never include UI-only preview controls (download button or overflow warning badge).
- **INV-2**: Both Classic Studio (`App.tsx`) and Auto-Generate (`AutoGeneratorPage.tsx`) shall inherit all three improvements automatically through the shared slide components without duplicating logic or changing `insta-api`.
- **INV-3**: External contributor avatar URLs shall fail gracefully to initials if missing, blocked by CORS, or broken so `html2canvas` export never breaks or renders broken image icons.
- **INV-4**: Existing presets (`cobra`, `Carbonyl`, `chromem-go`) shall render cleanly with zero new overflow warnings or `oxlint` warnings.

### Out of scope
- Tabbed Form Editor, `.zip`/PDF export, `4:5` portrait mode, skeleton loading shimmer, Instagram safe-zone overlay, or theme chip pickers.
- Changes to `insta-api`, `renderer`, or `AppRouter.tsx`.

### Must not change
- Existing `localStorage` keys (`carousel-maker-ui:*` and `carousel-maker-ui:auto:*`), preset schemas, or `#slide-N` element IDs used by `html2canvas`.

## Requirements

### 1. Slide 5 — Stop truncating quickstart & remove hardcoded Go label
- **REQ-01**: WHEN `slide5.quickstart` is too long for a single line at `1080px` width, THEN `.s5-quickstart` shall wrap cleanly across lines (`white-space: pre-wrap; overflow-wrap: anywhere;`) instead of truncating with `...`.
- **REQ-02**: WHEN `Slide5` renders `minimalSetup`, THEN `Slide5` shall omit the hardcoded `language="go"` prop so `CodeBlock`'s existing language detector picks the matching syntax grammar (`bash`, `python`, or `go`) and shall derive the code tab label accordingly (`setup.sh` for `bash`, `main.py` for `python`, `main.go` for `go`).
- **REQ-03**: IF `slide5.headline` is omitted, THEN `Slide5` shall fall back to a language-neutral headline (`"Get Started in Seconds."`) instead of `"Add This to Your Go.mod Today."`.

### 2. Slide 1 — Dynamic language label & real contributor avatars
- **REQ-04**: `Slide1Data` in `carousel-maker-ui/src/types/carousel.ts` shall declare optional `contributorAvatars?: string[]` matching `insta-api`'s `CarouselData.Slide1`.
- **REQ-05**: WHEN `slide1.contributorAvatars` contains valid `https://` or `http://` image URLs, THEN `Slide1` shall render up to 4 circular avatar images (`crossOrigin="anonymous"`, `referrerPolicy="no-referrer"`, `alt=""`) and fall back to the existing initials badge for any missing or errored image (`onError`).
- **REQ-06**: WHEN `Slide1` renders the vertical language bar label, THEN it shall derive the primary language name dynamically (for example, from `highlightedText` when it names a known language such as Go, Python, Rust, TypeScript, JavaScript, Java, or C++, defaulting to `"Primary"`) instead of always printing `"Go"`.

### 3. SlideWrapper — Live overflow warning & unobstructed download bar
- **REQ-07**: WHEN rendered inside the workspace preview, `SlideWrapper` shall place the per-slide **Download PNG** button in a compact toolbar strip immediately *below* `.slide-scale-frame` (outside `#slide-N` and `#slide-N-wrap`) so hovering never covers Slide 1's top-right GitHub Star button.
- **REQ-08**: `SlideWrapper` shall measure `.slide-content` (or `#slide-N` when `.slide-content` is absent) via `ResizeObserver` and a content-change effect, and WHEN `scrollHeight > clientHeight + 2` or `scrollWidth > clientWidth + 2`, THEN `SlideWrapper` shall display an amber `"Overflow — trim text"` badge inside that external toolbar strip (never inside `#slide-N`).

### Edge-case matrix

| Case | Expected result |
| :--- | :--- |
| `quickstart = "go get github.com/some-very-long-org/some-very-long-repo-name/v2@latest"` | Wraps cleanly; zero ellipsis clipping |
| `minimalSetup = "from fastapi import FastAPI\napp = FastAPI()"` | Detected as `python`, labeled `main.py` |
| `minimalSetup = "pip install requests"` | Detected as `bash`, labeled `setup.sh` |
| `minimalSetup = "package main\nfunc main() {}"` | Detected as `go`, labeled `main.go` |
| `contributorAvatars = ["https://avatars.example/1.png", "javascript:alert(1)"]` | Only `http(s)` URL rendered as `<img>`; invalid entry falls back to initials |
| Avatar `<img>` fails to load (`onError`) | Seamlessly swaps that slot to initials badge; no broken image icon |
| `highlightedText = "Python"` | Vertical language bar reads `Python 98.7%` |
| `highlightedText = "Go (golang)"` | Vertical language bar reads `Go 98.7%` |
| `highlightedText = "Modern CLI Framework"` (no known language) | Vertical language bar reads `Primary 98.7%` |
| Slide 3 has 30 lines of code exceeding `1080px` | External strip shows amber `Overflow — trim text` badge; exported PNG has no badge |
| Existing `cobra` preset | Zero overflow badges shown across Slides 1–5 |

## Verification

- **Helper unit tests**: extract tiny pure helpers (language label resolver, safe avatar URL filter, snippet metadata detector) and verify all edge-case matrix rows with `node --test` (extending `carousel-maker-ui/tests/`).
- **Typecheck / Lint / Build**: `npx tsc --noEmit`, `npm run lint` (`oxlint`), and `npm run build` (`vite build`) in `carousel-maker-ui` all pass with exit code `0`.
- **Live visual / DOM check**: launch `vite dev` or `vite preview` and verify (or record as `NOT VERIFIED` if browser unavailable):
  1. Download button sits below each slide frame and never overlaps Slide 1's Star pill.
  2. Long `quickstart` command wraps cleanly in Slide 5 with no `...` truncation.
  3. Overlong Slide 3 text triggers the external `Overflow — trim text` badge without affecting exported PNG dimensions (`1080×1080`).
  4. `cobra` preset shows zero overflow badges across Slides 1–5.
