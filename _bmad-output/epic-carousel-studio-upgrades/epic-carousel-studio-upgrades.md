---
type: epic
title: "Carousel Maker UI — Bundled Export, 4:5 Portrait Mode, and Tabbed Form Editor"
covers: []
okrs: ["OKR-1", "OKR-2", "OKR-3"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-4"]
sources:
  - carousel-maker-ui/DESIGN.md
  - carousel-maker-ui/src/types/carousel.ts
  - carousel-maker-ui/src/utils/exportCarousel.ts
  - carousel-maker-ui/src/components/Slides/SlideWrapper.tsx
  - carousel-maker-ui/src/components/EditorPanel.tsx
  - carousel-maker-ui/src/App.tsx
  - carousel-maker-ui/src/pages/AutoGeneratorPage.tsx
companions:
  - carousel-maker-ui/DESIGN.md
after: []
refined: true
risk: medium
---

# Carousel Maker UI — Bundled Export, 4:5 Portrait Mode, and Tabbed Form Editor

## Description

Upgrade `carousel-maker-ui` across both Classic Studio and Auto-Generate with three high-ROI workflow improvements: single-file bundled exports (`.zip` with 5 PNGs + `caption.txt`, and 5-page `PDF`), a `4:5` portrait (`1080×1350`) canvas/export toggle, and a shared tabbed visual form editor synced two-way with raw JSON.

## Outcome

Creators using Classic Studio or Auto-Generate can edit carousel content without hand-editing raw JSON, preview and export in `1:1` or `4:5` portrait format, and download a single `.zip` or `PDF` bundle in one click.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-1 | Browser download prompts per full carousel export | 5 sequential PNG downloads, no caption | 1 `.zip` download (5 PNGs + `caption.txt`) OR 1 5-page `PDF` | Both `.zip` and `PDF` work across Classic Studio & Auto-Generate | Single-slide PNG, `.zip`, and `PDF` all pass live `html2canvas` dimension checks | Live browser download verification + unit tests | S1 |
| OKR-2 | Supported export/preview aspect ratios with zero preset overflow | `1:1` (`1080×1080`) only | `1:1` and `4:5` (`1080×1350`) toggle in preview & export | Exact `1080×1080` and `1080×1350` PNG/PDF output with `0` overflow badges on presets | Persistence across reloads + live re-measure on toggle | Live headless Chrome CDP check on `cobra`, `Carbonyl`, `chromem-go` | S2 |
| OKR-3 | Slide editing workflow without raw JSON | Raw JSON textarea only | Form tabs for Slides 1–5 synced two-way with raw JSON | Safe invalid-JSON guard preserving `jsonrepair` + zero lost fields across tab switches | Shared component active on both Classic Studio & Auto-Generate | Unit tests on form/JSON state helpers + live UI round-trip check | S3 |

## Invariants

- **INV-1 — Export isolation:** Exported PNG, `.zip`, and `PDF` outputs captured from `#slide-1`..`#slide-5` shall never include preview-only UI controls (download button, overflow warning badge, or aspect-ratio controls).
- **INV-2 — Route parity:** Both Classic Studio (`App.tsx`) and Auto-Generate (`AutoGeneratorPage.tsx`) shall share the export helper, aspect-ratio mode, and tabbed form editor without duplicating logic or modifying `insta-api`.
- **INV-3 — Preserved contracts:** Existing `localStorage` keys (`carousel-maker-ui:*` and `carousel-maker-ui:auto:*`), preset schemas, and `#slide-N` element IDs shall remain backwards-compatible.
- **INV-4 — Clean baseline presets:** Existing presets (`cobra`, `Carbonyl`, `chromem-go`) shall render with zero overflow badges in both `1:1` and `4:5` modes and zero `oxlint` warnings.

## Requirements

- **REQ-01 (OKR-1) — ZIP bundle export:** WHEN a user triggers `.zip` export in Classic Studio or Auto-Generate, the UI shall capture `#slide-1`..`#slide-5` through `exportCarousel.ts` and download one `.zip` archive containing 5 PNGs plus `caption.txt` whenever `caption` or `hashtags` are non-empty.
- **REQ-02 (OKR-1) — PDF bundle export:** WHEN a user triggers `PDF` export in Classic Studio or Auto-Generate, the UI shall capture `#slide-1`..`#slide-5` through `exportCarousel.ts` and download one 5-page PDF sized to the active slide aspect ratio with one slide per page and zero cropping.
- **REQ-03 — Bundle export failure handling:** IF `html2canvas` fails on any slide during `.zip` or `PDF` export, THEN the UI shall abort creating a partial archive or PDF, restore export controls to idle state, and display the failing slide number and error message in the alert banner.
- **REQ-04 — Single export helper:** `App.tsx` shall delegate single-slide PNG export to `exportCarousel.ts` instead of maintaining a duplicate `html2canvas` implementation.
- **REQ-11 (OKR-1) — Classic Studio caption card:** Classic Studio (`App.tsx`) shall display editable `caption` and `hashtags` fields with a copy action synced to `CarouselData` and bundled as `caption.txt` inside `.zip` exports when non-empty.
- **REQ-05 (OKR-2) — Aspect-ratio toggle:** WHEN a user switches the aspect ratio between `1:1` (`1080×1080`) and `4:5` (`1080×1350`), `SlideWrapper` shall update preview frame scaling, `.slide-inner` dimensions, and live overflow measurement to match the selected ratio and persist the selection in `localStorage`.
- **REQ-06 (OKR-2) — Aspect-ratio export fidelity:** WHEN exporting a single PNG, `.zip`, or `PDF` while `4:5` is active, `exportCarousel.ts` shall capture each `#slide-N` at `1080×1350` pixels (and `1080×1080` while `1:1` is active) with zero cropping or scaling distortion.
- **REQ-07 — Aspect-ratio overflow re-check:** IF a user switches from `4:5` back to `1:1` and content exceeds `1080px` height, THEN `SlideWrapper` shall immediately re-measure and display the external `"Overflow — trim text"` badge without altering `#slide-N`.
- **REQ-08 (OKR-3) — Tabbed slide form editor:** WHEN a user selects `Form` mode in the shared editor, the UI shall render tabs for Slides 1–5 exposing structured inputs for all `CarouselData` fields (including `contributorAvatars` and dynamic list rows for `tags`, `features`, `points`, `resources`, and `ctas`), syncing changes live to preview and JSON state.
- **REQ-09 (OKR-3) — Two-way Form/JSON sync:** WHEN a user toggles between `Form` mode and `Raw JSON` mode, the UI shall preserve all edits two-way with zero dropped fields and keep `jsonrepair` recovery intact for raw JSON.
- **REQ-10 — Invalid JSON guard:** IF the raw JSON textarea contains invalid JSON when the user tries to switch to `Form` mode, THEN the UI shall keep `Raw JSON` active and display the parse error with the existing `Auto-Repair JSON` action instead of overwriting the draft.
- **REQ-12 (OKR-3) — Default editor mode:** On first load with no saved editor-mode preference, the shared editor shall open in `Form` mode.

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **S1** | Single-file Export Bundle (`.zip` + `PDF`) & shared export helper cleanup | REQ-01, REQ-02, REQ-03, REQ-04, REQ-11 | INV-1, INV-2, INV-3, INV-4 | OKR-1 |
| **S2** | `4:5` Portrait Mode (`1080×1350`) preview & export toggle | REQ-05, REQ-06, REQ-07 | INV-1, INV-2, INV-3, INV-4 | OKR-2 |
| **S3** | Shared Tabbed Visual Form Editor (Slide 1–5) + `Form` / `Raw JSON` toggle | REQ-08, REQ-09, REQ-10, REQ-12 | INV-2, INV-3, INV-4 | OKR-3 |

## Done when

- `.zip` export downloads 1 archive containing 5 PNGs (plus `caption.txt` when caption/hashtags exist) and `PDF` export downloads 1 5-page PDF on both Classic Studio and Auto-Generate (`OKR-1`, `INV-1`, `INV-2`).
- Switching between `1:1` and `4:5` updates preview frames, exported PNG/PDF dimensions (`1080×1080` vs `1080×1350`), and live overflow badges with zero preset warnings (`OKR-2`, `INV-4`).
- Tabbed `Form` editor edits Slides 1–5 live, round-trips cleanly with `Raw JSON`, and blocks switching away from invalid JSON until fixed or repaired (`OKR-3`, `INV-3`).
- `node --test`, `npx tsc --noEmit`, `npm run lint` (`oxlint`), and `npm run build` all pass with exit code `0`.

## Boundaries

- Non-goal: Saved history/drafts library, accent color palettes, clickable header theme chips, safe-zone overlay, or local background image uploads.
- Non-goal: Changes to `insta-api`, `renderer`, or `AppRouter.tsx`.
- Touch point: `carousel-maker-ui/package.json` — adds client bundling dependencies (e.g. `jszip`, `jspdf`) for S1; owner: `epic-carousel-studio-upgrades`.

## References

- design — `carousel-maker-ui/DESIGN.md`
- spec — `_bmad-output/spec-carousel-ui-quick-wins.md`
- code — `carousel-maker-ui/src/utils/exportCarousel.ts`
- code — `carousel-maker-ui/src/components/Slides/SlideWrapper.tsx`
- code — `carousel-maker-ui/src/components/EditorPanel.tsx`
- code — `carousel-maker-ui/src/App.tsx`
- code — `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx`

## Notes

- Decision: 2026-12-25 — User selected both `.zip` (5 PNGs + `caption.txt`) and `PDF` (5-page carousel) for bundled export (S1).
- Decision: 2026-12-25 — User accepted build order `S1 (Export Bundle) → S2 (4:5 Portrait) → S3 (Tabbed Form Editor)` (`2 → 3 → 1` from the original feature list) so `exportCarousel.ts` is consolidated once before `4:5` updates capture dimensions.
- Decision: 2026-12-25 — User chose to add an editable caption/hashtags card with copy action to Classic Studio in S1 (`REQ-11`).
- Decision: 2026-12-25 — User chose `Form` mode as the default editor mode on first load in S3 (`REQ-12`).
